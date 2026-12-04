import {
    Distortion,
    Filter,
    Gain,
    MembraneSynth,
    ToneAudioBuffer,
    ToneBufferSource,
    ToneAudioNode,
    Volume,
    now,
} from 'tone';
import { SongTone, Technique } from 'types';

const baseUrls: Record<number, string> = {
    1: '/samples/e1.mp3',
    2: '/samples/b2.mp3',
    3: '/samples/g3.mp3',
    4: '/samples/d4.mp3',
    5: '/samples/a5.mp3',
    6: '/samples/e6.mp3',
};

// Własne „głosy” zamiast Tone.Sampler: każda struna ma jedną próbkę, a wysokość dźwięku
// to prędkość jej odtwarzania. Dzięki temu można ją płynnie zmieniać w trakcie dźwięku
// (podciąganie, slide, vibrato). Struna gra jeden dźwięk naraz: nowa nuta ucisza poprzednią.
const buffers: Record<number, ToneAudioBuffer> = {};
let output: Volume | null = null;
// Wejście efektów: głosy strun → (przester → kolumna) → głośność.
let fxInput: Gain | null = null;
let fxNodes: ToneAudioNode[] = [];
type Voice = { gain: Gain };
const lastVoice: Record<number, Voice | undefined> = {};

const RELEASE = 0.25;
// Przy legato pomijamy początek próbki, żeby nie było słychać szarpnięcia.
const LEGATO_OFFSET = 0.05;

const rate = (semitones: number) => Math.pow(2, semitones / 12);

// Wczytuje próbki 6 strun i czeka, aż wszystkie będą gotowe.
export async function setupSamplePlayer(volume: Volume): Promise<void> {
    disposeSamplePlayer();
    output = volume;
    fxInput = new Gain(1);
    fxInput.connect(volume);
    await Promise.all(
        Object.entries(baseUrls).map(
            ([stringNumber, url]) =>
                new Promise<void>((resolve, reject) => {
                    buffers[Number(stringNumber)] = new ToneAudioBuffer(url, () => resolve(), reject);
                }),
        ),
    );
}

// Zwalnia próbki (przy wyjściu z widoku), żeby nie zostawały w pamięci.
export function disposeSamplePlayer(): void {
    Object.keys(buffers).forEach((k) => {
        buffers[Number(k)].dispose();
        delete buffers[Number(k)];
    });
    Object.keys(lastVoice).forEach((k) => delete lastVoice[Number(k)]);
    fxNodes.forEach((n) => n.dispose());
    fxNodes = [];
    fxInput?.dispose();
    fxInput = null;
    output = null;
}

// Brzmienie: czyste albo przester z prostym symulatorem kolumny (filtry obcinające skraje pasma).
// gain 0–100 to siła przesteru; głośność po przesterze jest wyrównywana, żeby nie był dużo głośniejszy.
export function setTone(tone: SongTone | undefined): void {
    if (!fxInput || !output) return;
    fxInput.disconnect();
    fxNodes.forEach((n) => n.dispose());
    fxNodes = [];
    const type = tone?.type ?? 'clean';
    if (type === 'clean') {
        fxInput.connect(output);
        return;
    }
    const g = Math.min(100, Math.max(0, tone?.gain ?? 50)) / 100;
    const metal = type === 'distortion';
    const drive = new Gain(metal ? 2 + 6 * g : 1 + 2.5 * g);
    const distortion = new Distortion({ distortion: metal ? 0.55 + 0.4 * g : 0.15 + 0.35 * g, oversample: '4x' });
    const lowCut = new Filter(metal ? 90 : 70, 'highpass');
    const mid = new Filter({ type: 'peaking', frequency: 900, Q: 0.9, gain: metal ? -4 : 0 });
    const highCut = new Filter({ type: 'lowpass', frequency: metal ? 4800 : 6000, rolloff: -24 });
    const level = new Gain(metal ? 0.42 - 0.12 * g : 0.75 - 0.2 * g);
    fxInput.chain(drive, distortion, lowCut, mid, highCut, level, output);
    fxNodes = [drive, distortion, lowCut, mid, highCut, level];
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

export type NoteOptions = {
    technique?: Technique;
    // Podciągnięcie w półtonach (1, 2, 3).
    bend?: number;
    // Próg, na którym ta struna grała poprzednio (start slide'u).
    fromFret?: number;
};

export function playNote(
    stringNumber: number,
    fret: number,
    durationSec: number,
    time?: number,
    opts: NoteOptions = {},
) {
    const buffer = buffers[stringNumber];
    if (!buffer || !buffer.loaded || !output || !fxInput) return;
    const destination = fxInput;
    const t = time ?? now();
    const { technique, bend = 2 } = opts;
    const legato =
        technique === 'hammer' || technique === 'pull' || technique === 'slideUp' || technique === 'slideDown';

    // Struna gra jeden dźwięk: wyciszamy poprzedni na tej strunie.
    const previous = lastVoice[stringNumber];
    if (previous) previous.gain.gain.setTargetAtTime(0, t, legato ? 0.006 : 0.012);

    let duration = Math.max(0.05, durationSec);
    let level = 1;
    if (legato) level = 0.75;
    if (technique === 'mute') {
        duration = Math.min(duration, 0.2);
        level = 0.85;
    }
    if (technique === 'dead') {
        duration = 0.04;
        level = 0.7;
    }

    const source = new ToneBufferSource(buffer);
    const gain = new Gain(0);
    let filter: Filter | null = null;
    if (technique === 'mute' || technique === 'dead') {
        filter = new Filter(technique === 'dead' ? 1400 : 750, 'lowpass');
        source.chain(filter, gain, destination);
    } else {
        source.chain(gain, destination);
    }

    // Obwiednia: szybkie wejście, a po czasie trwania wybrzmienie.
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(level, t + (legato ? 0.012 : 0.004));
    gain.gain.setTargetAtTime(0, t + duration, RELEASE / 4);

    // Wysokość dźwięku w czasie.
    const pr = source.playbackRate;
    const target = rate(fret);
    if (technique === 'slideUp' || technique === 'slideDown') {
        const from = opts.fromFret ?? (technique === 'slideUp' ? Math.max(0, fret - 2) : fret + 2);
        pr.setValueAtTime(rate(from), t);
        pr.exponentialRampToValueAtTime(target, t + Math.min(0.15, duration * 0.5));
    } else if (technique === 'bend') {
        const startBend = t + Math.min(0.06, duration * 0.15);
        pr.setValueAtTime(target, t);
        pr.setValueAtTime(target, startBend);
        pr.linearRampToValueAtTime(rate(fret + bend), startBend + Math.min(0.25, duration * 0.45));
    } else if (technique === 'release') {
        const startRelease = t + Math.min(0.08, duration * 0.2);
        pr.setValueAtTime(rate(fret + bend), t);
        pr.setValueAtTime(rate(fret + bend), startRelease);
        pr.linearRampToValueAtTime(target, startRelease + Math.min(0.2, duration * 0.4));
    } else if (technique === 'vibrato') {
        // Falowanie ±0,3 półtonu, ok. 5,5 razy na sekundę, po krótkim wejściu.
        pr.setValueAtTime(target, t);
        const steps = Math.min(240, Math.ceil(duration * 40));
        for (let k = 1; k <= steps; k++) {
            const tk = t + 0.12 + k / 40;
            if (tk > t + duration) break;
            pr.linearRampToValueAtTime(target * rate(0.3 * Math.sin(2 * Math.PI * 5.5 * (k / 40))), tk);
        }
    } else {
        pr.setValueAtTime(target, t);
    }

    const voice: Voice = { gain };
    lastVoice[stringNumber] = voice;
    source.onended = () => {
        if (lastVoice[stringNumber] === voice) delete lastVoice[stringNumber];
        source.dispose();
        gain.dispose();
        filter?.dispose();
    };
    source.start(t, legato ? LEGATO_OFFSET : 0);
    source.stop(t + duration + RELEASE * 2);
}
