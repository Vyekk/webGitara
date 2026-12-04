import {
    Filter,
    Limiter,
    Gain,
    MembraneSynth,
    Reverb,
    ToneAudioBuffer,
    ToneBufferSource,
    ToneAudioNode,
    Volume,
    WaveShaper,
    now,
} from 'tone';
import { SongTone, Technique } from 'types';

// Próbki: gitara elektryczna Fender nagrana bez wzmacniacza (FreePats „FSBS Electric Guitar Direct”,
// CC0 – domena publiczna). 19 wysokości od C2 do C#6, po 2 warianty każdej; brzmienie wzmacniacza
// robimy niżej w łańcuchu efektów. Dźwięk bierzemy z najbliższej próbki (najwyżej 2–3 półtony przesunięcia).
const SAMPLE_MIDI = [36, 40, 41, 45, 48, 50, 52, 55, 59, 61, 64, 67, 71, 72, 74, 77, 80, 82, 85];
const VARIANTS = 2;
const sampleUrl = (midi: number, variant: number) => `/samples/electric/${midi}_${variant}.mp3`;

// Wysokość pustych strun w stroju E standard (MIDI).
const OPEN_STRING_MIDI: Record<number, number> = { 1: 64, 2: 59, 3: 55, 4: 50, 5: 45, 6: 40 };

const samples = new Map<number, ToneAudioBuffer[]>();
// Wejście efektów: głosy strun → wzmacniacz → kolumna → pogłos → głośność.
let fxInput: Gain | null = null;
let fxNodes: ToneAudioNode[] = [];
let room: Reverb | null = null;
// Limiter na samym końcu: sygnał nigdy nie przekracza bezpiecznego poziomu (bez przycinania i charczenia).
let limiter: Limiter | null = null;

type Voice = { gain: Gain };
const lastVoice: Record<number, Voice | undefined> = {};

const RELEASE = 0.18;
// Przy legato pomijamy początek próbki, żeby nie było słychać szarpnięcia.
const LEGATO_OFFSET = 0.04;

const rate = (semitones: number) => Math.pow(2, semitones / 12);

const nearestSample = (midi: number) =>
    SAMPLE_MIDI.reduce((best, m) => (Math.abs(m - midi) < Math.abs(best - midi) ? m : best), SAMPLE_MIDI[0]);

// Wczytuje próbki i czeka, aż wszystkie będą gotowe.
export async function setupSamplePlayer(volume: Volume): Promise<void> {
    disposeSamplePlayer();
    fxInput = new Gain(1);
    limiter = new Limiter(-3);
    limiter.connect(volume);
    room = new Reverb({ decay: 1.1, preDelay: 0.01, wet: 0.1 });
    room.connect(limiter);
    fxInput.connect(room);
    await Promise.all(
        SAMPLE_MIDI.flatMap((midi) =>
            Array.from(
                { length: VARIANTS },
                (_, v) =>
                    new Promise<void>((resolve, reject) => {
                        const buffer = new ToneAudioBuffer(sampleUrl(midi, v + 1), () => resolve(), reject);
                        samples.set(midi, [...(samples.get(midi) ?? []), buffer]);
                    }),
            ),
        ),
    );
    await room.ready;
}

// Zwalnia próbki i efekty (przy wyjściu z widoku), żeby nie zostawały w pamięci.
export function disposeSamplePlayer(): void {
    samples.forEach((list) => list.forEach((b) => b.dispose()));
    samples.clear();
    Object.keys(lastVoice).forEach((k) => delete lastVoice[Number(k)]);
    fxNodes.forEach((n) => n.dispose());
    fxNodes = [];
    fxInput?.dispose();
    fxInput = null;
    room?.dispose();
    room = null;
    limiter?.dispose();
    limiter = null;
}

const shaper = (drive: number) => {
    const ws = new WaveShaper(tubeCurve(drive), 4096);
    ws.oversample = '4x';
    return ws;
};

// Krzywa przesteru zbliżona do lampowej: miękkie obcinanie, lekko niesymetryczne (parzyste harmoniczne).
const tubeCurve = (drive: number) => (x: number) => {
    const k = 1 + drive * 30;
    const y = Math.tanh(k * x + 0.08 * drive) - Math.tanh(0.08 * drive);
    return y / Math.tanh(k);
};

// Brzmienie: łańcuch jak w programowych symulatorach wzmacniaczy.
//  czyste:     lekka kompresja przez delikatne nasycenie + kolumna
//  crunch:     jeden stopień przesteru, kolumna
//  przester:   podbicie środka jak kostka (Tube Screamer), dwa stopnie przesteru, wycięty środek
//              po przesterze (typowy metal), kolumna 4x12 (rezonans basu, obcięta góra)
// gain 0–100 to siła przesteru; głośność na wyjściu jest wyrównywana.
export function setTone(tone: SongTone | undefined): void {
    if (!fxInput || !room) return;
    fxInput.disconnect();
    fxNodes.forEach((n) => n.dispose());
    fxNodes = [];
    const type = tone?.type ?? 'clean';
    const g = Math.min(100, Math.max(0, tone?.gain ?? 50)) / 100;

    const nodes: ToneAudioNode[] = [];
    if (type === 'clean') {
        nodes.push(
            new Filter(70, 'highpass'),
            shaper(0.02),
            new Filter({ type: 'peaking', frequency: 2500, Q: 0.8, gain: 2 }),
            new Filter({ type: 'lowpass', frequency: 7500, rolloff: -24 }),
            new Gain(0.9),
        );
    } else if (type === 'crunch') {
        nodes.push(
            new Filter(90, 'highpass'),
            new Filter({ type: 'peaking', frequency: 700, Q: 0.7, gain: 3 }),
            new Gain(1.5 + 3 * g),
            shaper(0.15 + 0.35 * g),
            new Filter({ type: 'peaking', frequency: 120, Q: 1, gain: 1 }),
            new Filter({ type: 'peaking', frequency: 2800, Q: 1, gain: 2 }),
            new Filter({ type: 'lowpass', frequency: 6000, rolloff: -48 }),
            new Filter({ type: 'highpass', frequency: 85, rolloff: -24 }),
            new Gain(0.45 - 0.12 * g),
        );
    } else {
        nodes.push(
            // Kostka przed wzmacniaczem: obcięty bas (zwarte riffy) i podbity środek.
            new Filter(140, 'highpass'),
            new Filter({ type: 'peaking', frequency: 750, Q: 0.8, gain: 6 }),
            new Gain(3 + 8 * g),
            shaper(0.45 + 0.4 * g),
            new Filter(40, 'highpass'),
            new Gain(2.5),
            shaper(0.5 + 0.3 * g),
            // Barwa wzmacniacza: wycięty środek, podbity bas i „presence”.
            new Filter({ type: 'lowshelf', frequency: 160, gain: 1 }),
            new Filter({ type: 'peaking', frequency: 500, Q: 0.9, gain: -6 }),
            new Filter({ type: 'peaking', frequency: 3000, Q: 1.1, gain: 4 }),
            // Kolumna 4x12: lekki rezonans basu i stromo obcięta góra (głośniki gitarowe nie grają powyżej ~5 kHz).
            // Najniższe częstotliwości wycinamy mocno: przy niskich strojach przeciążały małe głośniki.
            new Filter({ type: 'peaking', frequency: 120, Q: 1.2, gain: 1.5 }),
            new Filter({ type: 'lowpass', frequency: 5200, rolloff: -48 }),
            new Filter({ type: 'highpass', frequency: 95, rolloff: -24 }),
            new Gain(0.22 - 0.05 * g),
        );
    }
    fxInput.chain(...nodes, room);
    fxNodes = nodes;
}

export type NoteOptions = {
    technique?: Technique;
    // Podciągnięcie w półtonach (1, 2, 3).
    bend?: number;
    // Próg, na którym ta struna grała poprzednio (start slide'u).
    fromFret?: number;
    // Głośność uderzenia 0–1 (różnicujemy uderzenia, żeby nie brzmiały jak z automatu).
    velocity?: number;
    // Przebieg podciągnięcia: [część czasu dźwięku 0–1, półtony].
    bendPoints?: [number, number][];
    // Vibrato razem z inną techniką.
    vibrato?: boolean;
};

// Flażolet naturalny: wysokość zależy od miejsca dotknięcia struny (węzła), a nie od progu.
const HARMONIC_INTERVAL: Record<number, number> = { 12: 12, 24: 24, 7: 19, 19: 19, 5: 24, 4: 28, 9: 28, 16: 28, 3: 31 };

export function playNote(
    stringNumber: number,
    fret: number,
    durationSec: number,
    time?: number,
    opts: NoteOptions = {},
) {
    const open = OPEN_STRING_MIDI[stringNumber];
    if (open === undefined || !fxInput) return;
    const { technique, bend = 2 } = opts;
    // Wysokość brzmiąca: flażolet naturalny według węzła, sztuczny (pinch) ok. oktawę i kwintę wyżej.
    let midi = open + fret;
    if (technique === 'harmonic') midi = open + (HARMONIC_INTERVAL[fret] ?? fret + 12);
    if (technique === 'pinch') midi = open + fret + (open + fret + 19 <= 90 ? 19 : 12);
    const sampleMidi = nearestSample(midi);
    const variants = samples.get(sampleMidi);
    const buffer = variants?.[Math.floor(Math.random() * variants.length)];
    if (!buffer || !buffer.loaded) return;

    const t = time ?? now();
    const legato =
        technique === 'hammer' ||
        technique === 'pull' ||
        technique === 'slideUp' ||
        technique === 'slideDown' ||
        technique === 'tap';
    // Przesunięcie wysokości względem próbki.
    const base = midi - sampleMidi;

    // Struna gra jeden dźwięk: wyciszamy poprzedni na tej strunie.
    const previous = lastVoice[stringNumber];
    if (previous) previous.gain.gain.setTargetAtTime(0, t, legato ? 0.006 : 0.012);

    let duration = Math.max(0.05, durationSec);
    let level = opts.velocity ?? 1;
    if (legato) level *= 0.8;
    // Palm mute: dłoń gasi strunę, ale atak kostki zostaje. Dźwięk nie jest ucinany, tylko bardzo szybko
    // wygasa (szybciej przy krótkich nutach, np. w galopie); całość trwa najwyżej ok. 0,35 s.
    const muteDecay =
        technique === 'mute' ? Math.min(0.07, Math.max(0.03, durationSec * 0.2)) * (0.85 + Math.random() * 0.3) : 0;
    if (technique === 'mute') {
        duration = Math.min(duration, 0.3);
        // Przytłumiona struna drga słabiej, więc mniej się przesterowuje (ciemniejsze „czug”).
        level *= 0.6;
    }
    if (technique === 'dead') {
        duration = 0.035;
        level *= 0.75;
    }
    if (technique === 'harmonic' || technique === 'pinch') level *= 0.85;

    const source = new ToneBufferSource(buffer);
    const gain = new Gain(0);
    let filter: Filter | null = null;
    let thump: Filter | null = null;
    if (technique === 'mute') {
        // Filtr startuje otwarty (krótki, jasny atak kostki) i w ok. 10 ms zamyka się do ~300 Hz;
        // rezonans i podbicie ok. 220 Hz (przechodzi przez wzmacniacz, niższe tony on obcina)
        // dają niski „kopniak”, który przez przester brzmi jak „czug”.
        filter = new Filter({ type: 'lowpass', frequency: 3000, Q: 2 });
        filter.frequency.setValueAtTime(3000, t);
        filter.frequency.exponentialRampToValueAtTime(260 + Math.random() * 80, t + 0.01);
        thump = new Filter({ type: 'peaking', frequency: 220, Q: 1.2, gain: 8 });
        source.chain(filter, thump, gain, fxInput);
    } else if (technique === 'dead') {
        filter = new Filter(1200, 'lowpass');
        source.chain(filter, gain, fxInput);
    } else {
        source.chain(gain, fxInput);
    }

    // Obwiednia: szybkie wejście, a po czasie trwania wybrzmienie.
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(level, t + (legato ? 0.012 : 0.003));
    if (muteDecay) gain.gain.setTargetAtTime(0, t + 0.012, muteDecay);
    gain.gain.setTargetAtTime(0, t + duration, RELEASE / 4);

    // Wysokość dźwięku w czasie: punkty (czas, półtony względem docelowego dźwięku), potem ewentualne vibrato.
    const path: [number, number][] = [[t, 0]];
    if (technique === 'slideUp' || technique === 'slideDown') {
        const from = opts.fromFret ?? (technique === 'slideUp' ? Math.max(0, fret - 2) : fret + 2);
        path[0] = [t, from - fret];
        path.push([t + Math.min(0.15, duration * 0.5), 0]);
    } else if (technique === 'bend' && opts.bendPoints?.length) {
        opts.bendPoints.forEach(([part, semis]) => path.push([t + Math.max(0.005, part) * duration, semis]));
    } else if (technique === 'bend') {
        const startBend = t + Math.min(0.06, duration * 0.15);
        path.push([startBend, 0], [startBend + Math.min(0.25, duration * 0.45), bend]);
    } else if (technique === 'release') {
        const startRelease = t + Math.min(0.08, duration * 0.2);
        path[0] = [t, bend];
        path.push([startRelease, bend], [startRelease + Math.min(0.2, duration * 0.4), 0]);
    }
    const withVibrato = technique === 'vibrato' || opts.vibrato;
    const pr = source.playbackRate;
    const semisAt = (when: number) => {
        let v = path[0][1];
        for (let i = 1; i < path.length; i++) {
            const [t0, v0] = path[i - 1];
            const [t1, v1] = path[i];
            if (when >= t1) v = v1;
            else if (when > t0) return v0 + ((v1 - v0) * (when - t0)) / (t1 - t0);
        }
        return v;
    };
    pr.setValueAtTime(rate(base + path[0][1]), t);
    if (withVibrato || path.length > 1) {
        // Próbkujemy przebieg co 25 ms; vibrato ±0,3 półtonu ok. 5,5 razy na sekundę po krótkim wejściu.
        const end = t + duration;
        const steps = Math.min(400, Math.ceil(duration * 40));
        for (let k = 1; k <= steps; k++) {
            const tk = t + k / 40;
            if (tk > end) break;
            const vib = withVibrato && tk > t + 0.12 ? 0.3 * Math.sin(2 * Math.PI * 5.5 * (tk - t)) : 0;
            pr.linearRampToValueAtTime(rate(base + semisAt(tk) + vib), tk);
        }
    }

    const voice: Voice = { gain };
    lastVoice[stringNumber] = voice;
    source.onended = () => {
        if (lastVoice[stringNumber] === voice) delete lastVoice[stringNumber];
        source.dispose();
        gain.dispose();
        filter?.dispose();
        thump?.dispose();
    };
    source.start(t, legato ? LEGATO_OFFSET : 0);
    source.stop(t + duration + RELEASE * 2);
}

let clickSynth: MembraneSynth | null = null;

// Klik metronomu: mocniejszy na pierwszą miarę taktu.
export function playClick(time: number, accent: boolean, volume: Volume) {
    if (!clickSynth) {
        clickSynth = new MembraneSynth({
            pitchDecay: 0.008,
            octaves: 2,
            envelope: { attack: 0.001, decay: 0.08, sustain: 0, release: 0.02 },
        }).connect(volume);
    }
    clickSynth.triggerAttackRelease(accent ? 'C6' : 'G5', 0.05, time, accent ? 1 : 0.55);
}

export function disposeClick() {
    clickSynth?.dispose();
    clickSynth = null;
}
