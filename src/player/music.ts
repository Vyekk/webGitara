import { Tablature, TabNote } from 'types';

// Rozdzielczość zegara (takty na ćwierćnutę), taka sama jak domyślna w Tone.js.
export const PPQ = 192;

// Długość nuty w ćwierćnutach.
export const DURATION_IN_QUARTERS: Record<string, number> = {
    '1n': 4,
    '2n': 2,
    '4n': 1,
    '8n': 0.5,
    '16n': 0.25,
    '32n': 0.125,
    '64n': 0.0625,
};

export const NUMBER_OF_FRETS = 24;

// Struny od 1 (wysokie E) do 6 (niskie E): dźwięk pustej struny w MIDI i nazwa.
export const STRINGS = [
    { number: 1, name: 'e', midi: 64 },
    { number: 2, name: 'H', midi: 59 },
    { number: 3, name: 'G', midi: 55 },
    { number: 4, name: 'D', midi: 50 },
    { number: 5, name: 'A', midi: 45 },
    { number: 6, name: 'E', midi: 40 },
];

export const stringColor = (stringNumber: number) => `var(--string-${stringNumber})`;

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'H'];

export const noteName = (stringNumber: number, fret: number): string => {
    const base = STRINGS.find((s) => s.number === stringNumber)?.midi ?? 0;
    return NOTE_NAMES[(base + fret) % 12];
};

export const stepDurationQuarters = (step: TabNote[] | undefined): number => {
    const first = step && step.length > 0 ? step[0] : undefined;
    return (first && DURATION_IN_QUARTERS[first.duration]) || 1;
};

// Początek każdego kroku w taktach zegara oraz długość całego utworu.
export const buildTimeline = (tablature: Tablature) => {
    const starts: number[] = [];
    let ticks = 0;
    tablature.forEach((step) => {
        starts.push(ticks);
        ticks += Math.round(stepDurationQuarters(step) * PPQ);
    });
    return { starts, totalTicks: ticks };
};

export const playableNotes = (step: TabNote[] | undefined) =>
    (step || []).filter((n): n is Extract<TabNote, { guitarString: number }> => !n.rest);

export const describeStep = (step: TabNote[] | undefined): string => {
    const notes = playableNotes(step);
    if (notes.length === 0) return 'pauza';
    if (notes.length > 1) return `${notes.length} dźwięki naraz`;
    const n = notes[0];
    const where = n.guitarFret === 0 ? 'pusta struna' : `${n.guitarFret}. próg`;
    return `struna ${STRINGS.find((s) => s.number === n.guitarString)?.name ?? n.guitarString}, ${where}`;
};
