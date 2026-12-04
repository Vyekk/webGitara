import type { TabNote, Tablature, Technique } from 'types';

// Import partii gitary z pliku XML Rocksmitha (ten, który powstaje po rozpakowaniu .psarc
// w Rocksmith Custom Song Toolkit z opcją „SNG to XML”, albo zapisany w edytorze EOF).
// Plik czytamy w przeglądarce; na serwer trafia tylko gotowa tabulatura.
//
// Rocksmith zapisuje nuty w sekundach, z mapą uderzeń (ebeat) i kilkoma poziomami trudności.
// Składamy pełną wersję (najwyższy poziom każdej frazy) i przeliczamy czas na nasze kroki
// z dokładnością do szesnastek.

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

// Wartości rytmiczne w szesnastkach, od najdłuższej.
const DURATIONS: [number, string][] = [
    [16, '1n'],
    [8, '2n'],
    [4, '4n'],
    [2, '8n'],
    [1, '16n'],
];

const splitDuration = (slots: number): string[] => {
    const out: string[] = [];
    let rest = slots;
    for (const [size, code] of DURATIONS) {
        while (rest >= size) {
            out.push(code);
            rest -= size;
        }
    }
    return out;
};

type RawNote = {
    time: number;
    rsString: number;
    fret: number;
    a: Attrs;
};

type ParsedNote = {
    guitarString: number;
    guitarFret: number;
    technique?: Technique;
    bend?: number;
    linkNext: boolean;
    slideTo: number;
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
    const slotsPerBeat = 4 * quartersPerBeat;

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
    const slotOf = (t: number) => Math.round(beatPosition(t) * slotsPerBeat);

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
        for (const m of block.matchAll(/<note\s[^>]*>/g)) {
            const a = attrs(m[0]);
            const time = num(a.time);
            if (time < from || time >= to) continue;
            out.push({ time, notes: [{ time, rsString: num(a.string), fret: num(a.fret), a }] });
        }
        for (const m of block.matchAll(/<chord\s([^>]*?)(\/>|>([\s\S]*?)<\/chord>)/g)) {
            const a = attrs(m[1]);
            const time = num(a.time);
            if (time < from || time >= to) continue;
            const inner = m[3] ?? '';
            let notes: RawNote[] = [...inner.matchAll(/<chordNote\s[^>]*>/g)].map((n) => {
                const na = attrs(n[0]);
                return { time, rsString: num(na.string), fret: num(na.fret), a: na };
            });
            if (notes.length === 0) {
                const frets = templates[num(a.chordId)] ?? [];
                notes = frets
                    .map((fret, rsString) => ({ time, rsString, fret, a: {} as Attrs }))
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
        if (a.mute === '1' || chord?.fretHandMute === '1') technique = 'dead';
        else if (link && link.slideTo >= 0) technique = raw.fret >= link.fret ? 'slideUp' : 'slideDown';
        else if (a.hammerOn === '1') technique = 'hammer';
        else if (a.pullOff === '1') technique = 'pull';
        else if (a.hopo === '1' || chord?.hopo === '1') {
            technique = (lastFret[guitarString] ?? -1) <= raw.fret ? 'hammer' : 'pull';
        } else if (num(a.bend) > 0) {
            technique = 'bend';
            bend = Math.min(3, Math.max(1, Math.round(num(a.bend) * 2)));
        } else if (num(a.vibrato) > 0) technique = 'vibrato';
        else if (a.palmMute === '1' || chord?.palmMute === '1') technique = 'mute';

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
        return {
            guitarString,
            guitarFret: technique === 'dead' ? 0 : raw.fret,
            technique,
            bend,
            linkNext: a.linkNext === '1',
            slideTo,
        };
    };

    // Grupujemy po pozycji w siatce szesnastek; jedna struna raz na krok.
    const groups = new Map<number, ParsedNote[]>();
    let collisions = 0;
    for (const ev of events) {
        const slot = slotOf(ev.time);
        const group = groups.get(slot) ?? [];
        for (const raw of ev.notes) {
            const note = toNote(raw, ev.chord);
            if (!note) continue;
            if (group.some((n) => n.guitarString === note.guitarString)) {
                collisions++;
                continue;
            }
            group.push(note);
        }
        if (group.length) groups.set(slot, group);
    }
    const slots = [...groups.keys()].sort((x, y) => x - y);
    if (slots.length === 0) throw new RocksmithImportError('W pliku nie ma żadnych nut do zagrania.');

    // Start od początku taktu, w którym jest pierwsza nuta.
    const firstBeat = Math.floor(slots[0] / slotsPerBeat);
    let barStartBeat = 0;
    beats.forEach((b, i) => {
        if (b.measure >= 0 && i <= firstBeat) barStartBeat = i;
    });
    const startSlot = barStartBeat * slotsPerBeat;

    const tablature: Tablature = [];
    const pushRests = (count: number) => {
        splitDuration(count).forEach((duration) => tablature.push([{ rest: true, duration }]));
    };
    if (slots[0] > startSlot) pushRests(slots[0] - startSlot);

    let notesCount = 0;
    slots.forEach((slot, i) => {
        const gap = i + 1 < slots.length ? slots[i + 1] - slot : 4;
        const [first, ...rest] = splitDuration(Math.max(1, gap));
        const step: TabNote[] = groups.get(slot)!.map((n) => {
            notesCount++;
            const note: Extract<TabNote, { guitarString: number }> = {
                guitarString: n.guitarString,
                guitarFret: n.guitarFret,
                duration: first,
            };
            if (n.technique) note.technique = n.technique;
            if (n.bend) note.bend = n.bend;
            return note;
        });
        tablature.push(step);
        rest.forEach((duration) => tablature.push([{ rest: true, duration }]));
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
            `${collisions} nut wypadło w tym samym miejscu na tej samej strunie po zaokrągleniu rytmu do szesnastek. ` +
                'Sprawdź szybkie fragmenty w edytorze.',
        );
    }
    if (ties > 0) warnings.push(`Połączono ${ties} przedłużonych dźwięków (bez ponownego szarpnięcia).`);

    return {
        title: text(xml, 'title'),
        artist: text(xml, 'artistName'),
        arrangement,
        bpm,
        tablature,
        notesCount,
        tuning,
        capo,
        warnings,
    };
}
