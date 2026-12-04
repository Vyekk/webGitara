import { Tablature, TabNote, Technique } from 'types';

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
    // Triole: trzy nuty w czasie dwóch.
    '4t': 2 / 3,
    '8t': 1 / 3,
    '16t': 1 / 6,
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
    const string = `struna ${STRINGS.find((s) => s.number === n.guitarString)?.name ?? n.guitarString}`;
    if (n.technique === 'dead') return `${string}, stłumiona`;
    const where = n.guitarFret === 0 ? 'pusta struna' : `${n.guitarFret}. próg`;
    const technique = techniqueName(n);
    return `${string}, ${where}${technique ? `, ${technique}` : ''}`;
};

// ---- Techniki gry ----

type PlayedNote = Extract<TabNote, { guitarString: number }>;

const PREFIX: Record<string, Technique> = { h: 'hammer', p: 'pull', '/': 'slideUp', '\\': 'slideDown', t: 'tap' };
const SUFFIX: Record<string, Technique> = {
    b: 'bend',
    r: 'release',
    '~': 'vibrato',
    m: 'mute',
    '*': 'pinch',
    '<': 'harmonic',
};

// Zapis w komórce edytora, jak w tabulaturach: h7, p5, /7, \5 (przejście z poprzedniej nuty), t7 (tapping),
// 7b (podciągnięcie o cały ton; 7b1 pół tonu, 7b3 półtora), 7r (puszczenie), 7~ (vibrato), 7m (palm mute),
// 7* (flażolet sztuczny, pinch harmonic), 12< (flażolet naturalny), x (stłumiona struna).
// Na końcu można dopisać ~, żeby dodać vibrato do innej techniki: /7~, 7b~.
export const CELL_PATTERN = /^([hp/\\t])?(\d{1,2})?(b[123]?|r[123]?|~|m|\*|<)?(~)?$|^x$/;

export type CellNote = { fret: number; technique?: Technique; bend?: number; vibrato?: boolean };

export const parseCell = (value: string | undefined): CellNote | null => {
    if (!value) return null;
    const v = value.trim().toLowerCase();
    if (v === 'x') return { fret: 0, technique: 'dead' };
    const m = v.match(/^([hp/\\t])?(\d{1,2})(b[123]?|r[123]?|~|m|\*|<)?(~)?$/);
    if (!m) return null;
    const fret = Number(m[2]);
    if (fret > NUMBER_OF_FRETS) return null;
    const out: CellNote = { fret };
    if (m[1]) out.technique = PREFIX[m[1]];
    if (m[3]) {
        const technique = SUFFIX[m[3][0]];
        if (out.technique && technique === 'vibrato') out.vibrato = true;
        else if (!out.technique) out.technique = technique;
        if (technique === 'bend' || technique === 'release') out.bend = Number(m[3][1] || 2);
    }
    if (m[4]) {
        if (out.technique && out.technique !== 'vibrato') out.vibrato = true;
        else out.technique = 'vibrato';
    }
    return out;
};

export const formatCell = (n: {
    guitarFret: number;
    technique?: Technique;
    bend?: number;
    vibrato?: boolean;
}): string => {
    const t = n.technique;
    if (t === 'dead') return 'x';
    const extra = n.vibrato && t !== 'vibrato' ? '~' : '';
    const prefix = Object.keys(PREFIX).find((k) => PREFIX[k] === t);
    if (prefix) return `${prefix}${n.guitarFret}${extra}`;
    const suffix = Object.keys(SUFFIX).find((k) => SUFFIX[k] === t);
    if (!suffix) return `${n.guitarFret}${extra}`;
    const amount = (t === 'bend' || t === 'release') && n.bend && n.bend !== 2 ? n.bend : '';
    return `${n.guitarFret}${suffix}${amount}${extra}`;
};

const BEND_TEXT: Record<number, string> = { 1: '½', 2: '1', 3: '1½' };

// Krótki znaczek techniki na gryfie, w pasie nut i w tabulaturze.
export const techniqueMark = (n: PlayedNote): string => {
    const vib = n.vibrato && n.technique !== 'vibrato' ? '~' : '';
    return baseMark(n) + vib;
};

// Podciągnięcie z puszczeniem: w przebiegu z pliku wysokość po szczycie spada.
const bendReleases = (n: PlayedNote) => Boolean(n.bendPoints?.some(([, v], i, a) => i > 0 && v < a[i - 1][1]));

const baseMark = (n: PlayedNote): string => {
    switch (n.technique) {
        case 'hammer':
            return 'h';
        case 'pull':
            return 'p';
        case 'slideUp':
            return '/';
        case 'slideDown':
            return '\\';
        case 'bend':
            return `${bendReleases(n) ? '↑↓' : '↑'}${BEND_TEXT[n.bend ?? 2]}`;
        case 'tap':
            return 'T';
        case 'pinch':
            return 'PH';
        case 'harmonic':
            return '◇';
        case 'release':
            return `↓${BEND_TEXT[n.bend ?? 2]}`;
        case 'vibrato':
            return '~';
        case 'mute':
            return 'PM';
        case 'dead':
            return 'x';
        default:
            return '';
    }
};

const BEND_WORDS: Record<number, string> = { 1: 'pół tonu', 2: 'cały ton', 3: 'półtora tonu' };

// Pełna nazwa techniki do opisów („teraz: …”) i czytników ekranu.
export const techniqueName = (n: PlayedNote): string => {
    const base = baseName(n);
    if (n.vibrato && n.technique !== 'vibrato') return base ? `${base} z vibrato` : 'vibrato';
    return base;
};

const baseName = (n: PlayedNote): string => {
    switch (n.technique) {
        case 'hammer':
            return 'hammer-on';
        case 'pull':
            return 'pull-off';
        case 'slideUp':
        case 'slideDown':
            return 'slide';
        case 'bend':
            return `podciągnij o ${BEND_WORDS[n.bend ?? 2]}${bendReleases(n) ? ' i puść' : ''}`;
        case 'tap':
            return 'tapping';
        case 'pinch':
            return 'flażolet sztuczny (pinch harmonic)';
        case 'harmonic':
            return 'flażolet naturalny';
        case 'release':
            return `puść podciągnięcie (${BEND_WORDS[n.bend ?? 2]})`;
        case 'vibrato':
            return 'vibrato';
        case 'mute':
            return 'palm mute';
        case 'dead':
            return 'stłumiona struna';
        default:
            return '';
    }
};

// Dla każdego kroku: na którym progu każda struna grała ostatnio przed nim (do slide'ów i legato).
export const previousFrets = (steps: Tablature): Record<number, number>[] => {
    const last: Record<number, number> = {};
    return steps.map((step) => {
        const before = { ...last };
        playableNotes(step).forEach((n) => {
            if (n.technique !== 'dead') last[n.guitarString] = n.guitarFret;
        });
        return before;
    });
};
