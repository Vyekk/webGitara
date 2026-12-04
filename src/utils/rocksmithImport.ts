import type { SongTone, TabNote, Tablature, Technique } from 'types';

// Import partii gitary z pliku XML Rocksmitha (ten, który powstaje po rozpakowaniu .psarc
// w Rocksmith Custom Song Toolkit z opcją „SNG to XML”, albo zapisany w edytorze EOF).
// Plik czytamy w przeglądarce; na serwer trafia tylko gotowa tabulatura.
//
// Rocksmith zapisuje nuty w sekundach, z mapą uderzeń (ebeat) i kilkoma poziomami trudności.
// Składamy pełną wersję (najwyższy poziom każdej frazy) i przeliczamy czas na nasze kroki.
// Dla każdej ćwierćnuty wybieramy siatkę, która najlepiej pasuje: szesnastki, triole/sekstole
// albo trzydziestki dwójki (solówki często mają triole, a zaokrąglenie do szesnastek je psuło).

export type RocksmithImport = {
    title: string;
    artist: string;
    arrangement: string;
    bpm: number;
    tablature: Tablature;
    notesCount: number;
    // Przesunięcie każdej struny względem stroju E standard (w półtonach), od grubej E do cienkiej e.
    tuning: number[];
    capo: number;
    // Brzmienie ustawione według podstawowego brzmienia z pliku (np. Distortion → przester).
    tone: SongTone;
    warnings: string[];
};

type Attrs = Record<string, string>;

const attrs = (tag: string): Attrs => {
    const out: Attrs = {};
    for (const m of tag.matchAll(/([\w:]+)="([^"]*)"/g)) out[m[1]] = m[2];
    return out;
};

const num = (v: string | undefined, fallback = 0) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
};

const text = (xml: string, tag: string) => {
    const m = xml.match(new RegExp(`<${tag}>([^<]*)</${tag}>`));
    return m ? m[1].trim() : '';
};

// Rozdzielczość zegara jak w odtwarzaczu: 192 takty (ticks) na ćwierćnutę.
const PPQ = 192;
const TICKS: Record<string, number> = {
    '1n': 768,
    '2n': 384,
    '4n': 192,
    '4t': 128,
    '8n': 96,
    '8t': 64,
    '16n': 48,
    '16t': 32,
    '32n': 24,
    '64n': 12,
};
// Wartości od całej ćwierćnuty w górę (tylko od początku ćwierćnuty) i krótsze (wewnątrz ćwierćnuty).
const LONG: [number, string][] = [
    [768, '1n'],
    [384, '2n'],
    [192, '4n'],
];
const SHORT: [number, string][] = [
    [128, '4t'],
    [96, '8n'],
    [64, '8t'],
    [48, '16n'],
    [32, '16t'],
    [24, '32n'],
    [12, '64n'],
];
// Najmniej kawałków, którymi da się dokładnie wypełnić odcinek wewnątrz jednej ćwierćnuty.
const SPLIT: (string[] | null)[] = (() => {
    const best: (string[] | null)[] = Array(PPQ + 1).fill(null);
    best[0] = [];
    for (let len = 1; len <= PPQ; len++) {
        for (const [size, code] of SHORT) {
            const prev = len - size >= 0 ? best[len - size] : null;
            const current = best[len];
            if (prev && (!current || prev.length + 1 < current.length)) best[len] = [code, ...prev];
        }
    }
    return best;
})();

// Wartości rytmiczne wypełniające czas od `from` do `to` (w tickach): całe ćwierćnuty łączymy
// w dłuższe wartości, resztę dzielimy w obrębie ćwierćnut.
const splitTicks = (from: number, to: number): string[] => {
    const out: string[] = [];
    let cur = from;
    while (to - cur >= 12) {
        if (cur % PPQ === 0 && to - cur >= PPQ) {
            const long = LONG.find(([size]) => size <= to - cur) ?? LONG[LONG.length - 1];
            out.push(long[1]);
            cur += long[0];
            continue;
        }
        const segEnd = Math.min((Math.floor(cur / PPQ) + 1) * PPQ, to);
        const pieces = SPLIT[segEnd - cur];
        if (pieces) out.push(...pieces);
        else {
            // Odcinek, którego nie da się zapisać dokładnie (ułamek z zaokrąglenia): najbliższa krótsza wartość.
            const short = SHORT.find(([size]) => size <= segEnd - cur) ?? SHORT[SHORT.length - 1];
            out.push(short[1]);
        }
        cur = segEnd;
    }
    return out;
};

type RawNote = {
    time: number;
    rsString: number;
    fret: number;
    a: Attrs;
    // Zawartość elementu nuty (np. przebieg podciągnięcia <bendValues>).
    inner: string;
};

type ParsedNote = {
    guitarString: number;
    guitarFret: number;
    technique?: Technique;
    bend?: number;
    bendPoints?: [number, number][];
    vibrato?: boolean;
    sustainTicks: number;
};

export class RocksmithImportError extends Error {}

export function parseRocksmithXml(xml: string): RocksmithImport {
    if (!/<song[\s>]/.test(xml) || !/<ebeat\s/.test(xml)) {
        throw new RocksmithImportError('To nie wygląda na plik XML z partią Rocksmitha.');
    }
    const arrangement = text(xml, 'arrangement') || 'Lead';
    const properties = attrs(xml.match(/<arrangementProperties[^>]*>/)?.[0] ?? '');
    if (/bass/i.test(arrangement) || properties.pathBass === '1') {
        throw new RocksmithImportError(
            'To partia basowa. webGitara obsługuje gitarę 6-strunową: wybierz plik lead albo rhythm.',
        );
    }
    if (/vocal|showlight/i.test(arrangement) || /<vocals[\s>]/.test(xml)) {
        throw new RocksmithImportError('Ten plik nie zawiera nut gitary. Wybierz plik lead albo rhythm.');
    }

    const warnings: string[] = [];

    // --- Mapa uderzeń ---
    const beats = [...xml.matchAll(/<ebeat\s[^>]*>/g)].map((m) => {
        const a = attrs(m[0]);
        return { time: num(a.time), measure: num(a.measure, -1) };
    });
    if (beats.length < 2) throw new RocksmithImportError('W pliku brakuje mapy taktów (ebeat).');
    const beatTimes = beats.map((b) => b.time);

    const intervals = beatTimes
        .slice(1)
        .map((t, i) => t - beatTimes[i])
        .filter((d) => d > 0)
        .sort((x, y) => x - y);
    const medianInterval = intervals[Math.floor(intervals.length / 2)] || 0.5;
    const averageTempo = num(text(xml, 'averageTempo'));
    // Ile ćwierćnut ma jedno uderzenie z pliku (w taktach 6/8 i 12/8 uderzeniem bywa ósemka).
    let quartersPerBeat = 1;
    let bpm = Math.round(60 / medianInterval);
    if (averageTempo > 0) {
        const ratio = medianInterval / (60 / averageTempo);
        const options = [0.25, 0.5, 1, 2];
        quartersPerBeat = options.reduce((best, o) => (Math.abs(o - ratio) < Math.abs(best - ratio) ? o : best), 1);
        bpm = Math.round(60 / (medianInterval / quartersPerBeat));
    }
    bpm = Math.min(300, Math.max(30, bpm));

    // Pozycja w uderzeniach dla czasu w sekundach (między uderzeniami liniowo, poza mapą z ekstrapolacją).
    const beatPosition = (t: number): number => {
        if (t <= beatTimes[0]) return (t - beatTimes[0]) / (beatTimes[1] - beatTimes[0]);
        const last = beatTimes.length - 1;
        if (t >= beatTimes[last]) return last + (t - beatTimes[last]) / (beatTimes[last] - beatTimes[last - 1]);
        let lo = 0;
        let hi = last;
        while (hi - lo > 1) {
            const mid = (lo + hi) >> 1;
            if (beatTimes[mid] <= t) lo = mid;
            else hi = mid;
        }
        return lo + (t - beatTimes[lo]) / (beatTimes[lo + 1] - beatTimes[lo]);
    };
    // Czas w sekundach → ticki od początku mapy uderzeń (niezaokrąglone).
    const tickOf = (t: number) => beatPosition(t) * quartersPerBeat * PPQ;

    // --- Frazy, szablony akordów, poziomy trudności ---
    const phrases = [...(xml.match(/<phrases[\s\S]*?<\/phrases>/)?.[0] ?? '').matchAll(/<phrase\s[^>]*>/g)].map((m) =>
        num(attrs(m[0]).maxDifficulty),
    );
    const iterations = [
        ...(xml.match(/<phraseIterations[\s\S]*?<\/phraseIterations>/)?.[0] ?? '').matchAll(
            /<phraseIteration\s[^>]*>/g,
        ),
    ].map((m) => {
        const a = attrs(m[0]);
        return { time: num(a.time), phraseId: num(a.phraseId) };
    });
    const templates = [
        ...(xml.match(/<chordTemplates[\s\S]*?<\/chordTemplates>/)?.[0] ?? '').matchAll(/<chordTemplate\s[^>]*>/g),
    ].map((m) => {
        const a = attrs(m[0]);
        return [0, 1, 2, 3, 4, 5].map((s) => num(a[`fret${s}`], -1));
    });

    const levels = new Map<number, string>();
    for (const m of xml.matchAll(/<level difficulty="(\d+)">([\s\S]*?)<\/level>/g)) levels.set(Number(m[1]), m[2]);
    const transcription = xml.match(/<transcriptionTrack[^>]*>([\s\S]*?)<\/transcriptionTrack>/)?.[1] ?? '';
    const hasTranscription = /<note\s|<chord\s/.test(transcription);

    // Zdarzenie: pojedyncza nuta albo akord w danej chwili.
    type Event = { time: number; notes: RawNote[]; chord?: Attrs };

    const eventsFrom = (block: string, from: number, to: number): Event[] => {
        const out: Event[] = [];
        for (const m of block.matchAll(/<note\s([^>]*?)(\/>|>([\s\S]*?)<\/note>)/g)) {
            const a = attrs(m[1]);
            const time = num(a.time);
            if (time < from || time >= to) continue;
            out.push({ time, notes: [{ time, rsString: num(a.string), fret: num(a.fret), a, inner: m[3] ?? '' }] });
        }
        for (const m of block.matchAll(/<chord\s([^>]*?)(\/>|>([\s\S]*?)<\/chord>)/g)) {
            const a = attrs(m[1]);
            const time = num(a.time);
            if (time < from || time >= to) continue;
            const inner = m[3] ?? '';
            let notes: RawNote[] = [...inner.matchAll(/<chordNote\s([^>]*?)(\/>|>([\s\S]*?)<\/chordNote>)/g)].map(
                (n) => {
                    const na = attrs(n[1]);
                    return { time, rsString: num(na.string), fret: num(na.fret), a: na, inner: n[3] ?? '' };
                },
            );
            if (notes.length === 0) {
                const frets = templates[num(a.chordId)] ?? [];
                notes = frets
                    .map((fret, rsString) => ({ time, rsString, fret, a: {} as Attrs, inner: '' }))
                    .filter((n) => n.fret >= 0);
            }
            out.push({ time, notes, chord: a });
        }
        return out;
    };

    let events: Event[] = [];
    if (hasTranscription) {
        events = eventsFrom(transcription, -Infinity, Infinity);
    } else if (levels.size > 0) {
        iterations.forEach((it, i) => {
            const to = i + 1 < iterations.length ? iterations[i + 1].time : Infinity;
            const max = phrases[it.phraseId] ?? 0;
            // Najwyższy dostępny poziom nie wyższy niż maksymalny dla tej frazy.
            let level = max;
            while (level > 0 && !levels.has(level)) level--;
            const block = levels.get(level);
            if (block) events.push(...eventsFrom(block, it.time, to));
        });
        if (iterations.length === 0) {
            const top = Math.max(...levels.keys());
            events = eventsFrom(levels.get(top) ?? '', -Infinity, Infinity);
        }
    }
    events.sort((x, y) => x.time - y.time);
    if (events.length === 0) throw new RocksmithImportError('W pliku nie ma żadnych nut do zagrania.');

    // --- Nuty i techniki ---
    const lastFret: Record<number, number> = {};
    const pending: Record<number, { slideTo: number; fret: number } | undefined> = {};
    let ties = 0;
    let tooHigh = 0;

    const toNote = (raw: RawNote, chord?: Attrs): ParsedNote | null => {
        const guitarString = 6 - raw.rsString;
        if (guitarString < 1 || guitarString > 6) return null;
        if (raw.fret > 24) {
            tooHigh++;
            return null;
        }
        const a = raw.a;
        const link = pending[guitarString];
        pending[guitarString] = undefined;

        let technique: Technique | undefined;
        let bend: number | undefined;
        let bendPoints: [number, number][] | undefined;
        const sustainSec = num(a.sustain);
        if (a.mute === '1' || chord?.fretHandMute === '1') technique = 'dead';
        else if (link && link.slideTo >= 0) technique = raw.fret >= link.fret ? 'slideUp' : 'slideDown';
        else if (a.hammerOn === '1') technique = 'hammer';
        else if (a.pullOff === '1') technique = 'pull';
        else if (a.hopo === '1' || chord?.hopo === '1') {
            technique = (lastFret[guitarString] ?? -1) <= raw.fret ? 'hammer' : 'pull';
        } else if (a.tap === '1') technique = 'tap';
        else if (a.harmonicPinch === '1') technique = 'pinch';
        else if (a.harmonic === '1') technique = 'harmonic';
        else if (num(a.bend) > 0) {
            technique = 'bend';
            // Przebieg podciągnięcia: wartości w półtonach (2 = cały ton), czas względem wybrzmiewania.
            const span = Math.max(sustainSec, 0.25);
            const points = [...raw.inner.matchAll(/<bendValue\s[^>]*>/g)].map((m) => {
                const b = attrs(m[0]);
                const part = Math.min(1, Math.max(0, (num(b.time) - raw.time) / span));
                return [Math.round(part * 1000) / 1000, Math.min(6, Math.max(0, num(b.step)))] as [number, number];
            });
            const peak = Math.max(num(a.bend), ...points.map(([, v]) => v));
            bend = Math.min(3, Math.max(1, Math.round(peak)));
            if (points.length) bendPoints = points[0][0] > 0 ? [[0, 0], ...points] : points;
        } else if (num(a.vibrato) > 0) technique = 'vibrato';
        else if (a.palmMute === '1' || chord?.palmMute === '1') technique = 'mute';
        // Vibrato może być dodatkiem do innej techniki (np. slide albo podciągnięcie z vibrato).
        const vibrato =
            technique !== undefined && technique !== 'vibrato' && technique !== 'dead' && num(a.vibrato) > 0;

        // Nuta połączona z poprzednią (bez slide'u) na tym samym progu to przedłużenie dźwięku: nie szarpiemy ponownie.
        if (link && link.slideTo < 0 && link.fret === raw.fret && !technique) {
            ties++;
            return null;
        }

        const slideTo = num(a.slideTo, -1);
        if (a.linkNext === '1' || chord?.linkNext === '1' || slideTo >= 0) {
            pending[guitarString] = { slideTo, fret: raw.fret };
        }
        if (technique !== 'dead') lastFret[guitarString] = raw.fret;
        const sustainTicks = sustainSec > 0 ? Math.max(0, tickOf(raw.time + sustainSec) - tickOf(raw.time)) : 0;
        return {
            guitarString,
            guitarFret: technique === 'dead' ? 0 : raw.fret,
            technique,
            bend,
            bendPoints,
            vibrato: vibrato || undefined,
            sustainTicks,
        };
    };

    // Siatka dla każdej ćwierćnuty: 16-tki (48 ticków), sekstole/triole (32) albo 32-ki (24).
    // Wybieramy tę, przy której nuty najmniej się przesuwają (przy remisie prostszą).
    const GRIDS: [number, number][] = [
        [48, 0],
        [32, 3],
        [24, 6],
    ];
    const rawTicks = events.map((ev) => tickOf(ev.time));
    const byQuarter = new Map<number, number[]>();
    rawTicks.forEach((t) => {
        const q = Math.floor(t / PPQ);
        byQuarter.set(q, [...(byQuarter.get(q) ?? []), t]);
    });
    const gridOf = new Map<number, number>();
    byQuarter.forEach((list, q) => {
        let best = 48;
        let bestScore = Infinity;
        for (const [grid, bias] of GRIDS) {
            const err = Math.max(...list.map((t) => Math.abs(t - Math.round(t / grid) * grid)));
            if (err + bias < bestScore) {
                bestScore = err + bias;
                best = grid;
            }
        }
        gridOf.set(q, best);
    });
    const snap = (t: number) => {
        const grid = gridOf.get(Math.floor(t / PPQ)) ?? 48;
        return Math.round(t / grid) * grid;
    };

    // Grupujemy po pozycji w siatce; jedna struna raz na krok.
    const groups = new Map<number, ParsedNote[]>();
    let collisions = 0;
    events.forEach((ev, idx) => {
        const tick = snap(rawTicks[idx]);
        const group = groups.get(tick) ?? [];
        for (const raw of ev.notes) {
            const note = toNote(raw, ev.chord);
            if (!note) continue;
            if (group.some((n) => n.guitarString === note.guitarString)) {
                collisions++;
                continue;
            }
            group.push(note);
        }
        if (group.length) groups.set(tick, group);
    });
    const ticks = [...groups.keys()].sort((x, y) => x - y);
    if (ticks.length === 0) throw new RocksmithImportError('W pliku nie ma żadnych nut do zagrania.');

    // Start od początku taktu, w którym jest pierwsza nuta.
    const firstBeat = Math.floor(ticks[0] / (quartersPerBeat * PPQ));
    let barStartBeat = 0;
    beats.forEach((b, i) => {
        if (b.measure >= 0 && i <= firstBeat) barStartBeat = i;
    });
    const startTick = Math.round(barStartBeat * quartersPerBeat * PPQ);

    const tablature: Tablature = [];
    const pushRests = (codes: string[]) => codes.forEach((duration) => tablature.push([{ rest: true, duration }]));
    if (ticks[0] > startTick) pushRests(splitTicks(startTick, ticks[0]));

    let notesCount = 0;
    let triplets = 0;
    ticks.forEach((tick, i) => {
        const next = i + 1 < ticks.length ? ticks[i + 1] : tick + PPQ;
        const codes = splitTicks(tick, Math.max(next, tick + 12));
        const [first, ...rest] = codes.length ? codes : ['64n'];
        if (first.endsWith('t')) triplets++;
        const step: TabNote[] = groups.get(tick)!.map((n) => {
            notesCount++;
            const note: Extract<TabNote, { guitarString: number }> = {
                guitarString: n.guitarString,
                guitarFret: n.guitarFret,
                duration: first,
            };
            if (n.technique) note.technique = n.technique;
            if (n.bend) note.bend = n.bend;
            if (n.bendPoints) note.bendPoints = n.bendPoints;
            if (n.vibrato) note.vibrato = true;
            // Wybrzmiewanie zapisujemy tylko, gdy dźwięk trwa wyraźnie dłużej niż jego krok.
            if (n.sustainTicks > TICKS[first] + PPQ / 8) note.sustain = Math.round((n.sustainTicks / PPQ) * 100) / 100;
            return note;
        });
        tablature.push(step);
        pushRests(rest);
    });

    // --- Strój, kapodaster i ostrzeżenia ---
    const tuningAttrs = attrs(xml.match(/<tuning\s[^>]*>/)?.[0] ?? '');
    const tuning = [0, 1, 2, 3, 4, 5].map((s) => num(tuningAttrs[`string${s}`]));
    const capo = num(text(xml, 'capo'));
    if (tuning.some((t) => t !== 0)) {
        const names = ['E', 'A', 'D', 'G', 'H', 'e'];
        const changed = tuning
            .map((t, s) => (t !== 0 ? `${names[s]} ${t > 0 ? '+' : ''}${t}` : ''))
            .filter(Boolean)
            .join(', ');
        const dropD = tuning[0] === -2 && tuning.slice(1).every((t) => t === 0);
        warnings.push(
            `Utwór jest w stroju ${dropD ? 'drop D' : 'innym niż E standard'} (${changed} półtonu). ` +
                'webGitara gra na razie w E standard, więc niektóre dźwięki zabrzmią inaczej niż w oryginale.',
        );
    }
    if (capo > 0)
        warnings.push(`Utwór gra się z kapodastrem na ${capo}. progu. Progi są zapisane względem kapodastra.`);
    if (tooHigh > 0) warnings.push(`Pominięto ${tooHigh} nut powyżej 24. progu.`);
    if (collisions > 0) {
        warnings.push(
            `${collisions} nut wypadło w tym samym miejscu na tej samej strunie po zaokrągleniu rytmu. ` +
                'Sprawdź szybkie fragmenty w edytorze.',
        );
    }
    if (ties > 0) warnings.push(`Połączono ${ties} przedłużonych dźwięków (bez ponownego szarpnięcia).`);
    if (triplets > 0) warnings.push(`Rozpoznano triole w ${triplets} miejscach.`);

    // Brzmienie: według nazwy podstawowego brzmienia z pliku (nazwy wymyślają autorzy, więc szukamy słów kluczowych).
    const toneName = (text(xml, 'tonebase') || text(xml, 'tonea')).toLowerCase();
    const tone: SongTone = /dist|metal|lead|drive|heavy|high gain|hi-gain|thrash|djent/.test(toneName)
        ? { type: 'distortion', gain: 60 }
        : /crunch|rock|blues|overdrive/.test(toneName)
        ? { type: 'crunch', gain: 50 }
        : { type: 'clean', gain: 50 };

    return {
        title: text(xml, 'title'),
        artist: text(xml, 'artistName'),
        arrangement,
        bpm,
        tablature,
        notesCount,
        tuning,
        capo,
        tone,
        warnings,
    };
}
