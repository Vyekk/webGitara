import { Tablature, TabNote, Technique } from '../types/types';

export const USERNAME_MIN = 4;
export const USERNAME_MAX = 32; // users.username varchar(32)
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 72; // bcrypt bierze pod uwagę tylko pierwsze 72 bajty
export const EMAIL_MAX = 255;
export const TITLE_MAX = 40; // songs.title varchar(40)
export const COMMENT_MAX = 100; // comments.content varchar(100)
export const BPM_MIN = 30;
export const BPM_MAX = 300;
// Ok. 20 minut gęstego grania (np. 8,5-minutowy utwór w 212 BPM na samych szesnastkach to ok. 7200 kroków).
export const MAX_STEPS = 20000;
export const MAX_FRET = 24;
export const DURATIONS = ['1n', '2n', '4n', '8n', '16n', '32n', '64n', '4t', '8t', '16t'];
export type SongTone = { type: 'clean' | 'crunch' | 'distortion'; gain: number };
export const TONE_TYPES: SongTone['type'][] = ['clean', 'crunch', 'distortion'];

export const TECHNIQUES: Technique[] = [
    'hammer',
    'pull',
    'slideUp',
    'slideDown',
    'bend',
    'release',
    'vibrato',
    'mute',
    'dead',
    'tap',
    'harmonic',
    'pinch',
];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const USERNAME_RE = /^[\p{L}\p{N}_.-]+$/u;

// Każda funkcja zwraca komunikat błędu albo null, gdy wartość jest poprawna.

export const validateUsername = (value: unknown): string | null => {
    if (typeof value !== 'string') return 'Podaj nick';
    const v = value.trim();
    if (v.length < USERNAME_MIN) return `Nick musi mieć co najmniej ${USERNAME_MIN} znaki`;
    if (v.length > USERNAME_MAX) return `Nick może mieć najwyżej ${USERNAME_MAX} znaki`;
    if (!USERNAME_RE.test(v)) return 'Nick może zawierać tylko litery, cyfry oraz znaki _ . -';
    return null;
};

export const validateEmail = (value: unknown): string | null => {
    if (typeof value !== 'string' || !EMAIL_RE.test(value.trim()) || value.length > EMAIL_MAX) {
        return 'Podaj poprawny adres e-mail';
    }
    return null;
};

export const validatePassword = (value: unknown): string | null => {
    if (typeof value !== 'string' || value.length < PASSWORD_MIN) {
        return `Hasło musi mieć co najmniej ${PASSWORD_MIN} znaków`;
    }
    if (Buffer.byteLength(value, 'utf8') > PASSWORD_MAX) return 'Hasło jest za długie';
    return null;
};

const isInt = (v: unknown, min: number, max: number): v is number =>
    typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;

// Sprawdza tabulaturę i zwraca jej oczyszczoną kopię (tylko znane pola).
export const parseTablature = (value: unknown): { tablature?: Tablature; error?: string } => {
    if (!Array.isArray(value) || value.length === 0) return { error: 'Tabulatura jest pusta' };
    if (value.length > MAX_STEPS) return { error: `Tabulatura może mieć najwyżej ${MAX_STEPS} kroków` };

    const tablature: Tablature = [];
    let notesCount = 0;
    for (const step of value) {
        if (!Array.isArray(step) || step.length > 6) return { error: 'Nieprawidłowy krok tabulatury' };
        const cleanStep: TabNote[] = [];
        for (const note of step) {
            if (typeof note !== 'object' || note === null) return { error: 'Nieprawidłowa nuta w tabulaturze' };
            const { duration, rest, guitarString, guitarFret, technique, bend, bendPoints, vibrato, sustain } =
                note as Record<string, unknown>;
            if (typeof duration !== 'string' || !DURATIONS.includes(duration)) {
                return { error: 'Nieprawidłowa długość nuty' };
            }
            if (rest === true) {
                cleanStep.push({ rest: true, duration });
                continue;
            }
            if (!isInt(guitarString, 1, 6) || !isInt(guitarFret, 0, MAX_FRET)) {
                return { error: 'Nieprawidłowa struna albo próg w tabulaturze' };
            }
            const clean: Extract<TabNote, { guitarString: number }> = { duration, guitarString, guitarFret };
            if (technique !== undefined && technique !== null) {
                if (typeof technique !== 'string' || !TECHNIQUES.includes(technique as Technique)) {
                    return { error: 'Nieznana technika gry w tabulaturze' };
                }
                clean.technique = technique as Technique;
                if (technique === 'bend' || technique === 'release') {
                    clean.bend = isInt(bend, 1, 3) ? bend : 2;
                }
            }
            if (vibrato === true) clean.vibrato = true;
            if (typeof sustain === 'number' && Number.isFinite(sustain) && sustain > 0 && sustain <= 64) {
                clean.sustain = Math.round(sustain * 100) / 100;
            }
            if (
                Array.isArray(bendPoints) &&
                bendPoints.length > 0 &&
                bendPoints.length <= 32 &&
                bendPoints.every(
                    (p) =>
                        Array.isArray(p) &&
                        p.length === 2 &&
                        typeof p[0] === 'number' &&
                        typeof p[1] === 'number' &&
                        p[0] >= 0 &&
                        p[0] <= 1 &&
                        p[1] >= 0 &&
                        p[1] <= 6,
                )
            ) {
                clean.bendPoints = (bendPoints as [number, number][]).map(([t, v]) => [
                    Math.round(t * 1000) / 1000,
                    Math.round(v * 100) / 100,
                ]);
            }
            cleanStep.push(clean);
            notesCount++;
        }
        tablature.push(cleanStep);
    }
    if (notesCount === 0) return { error: 'Tabulatura nie zawiera żadnych dźwięków' };
    return { tablature };
};

export const parseSongInput = (
    body: Record<string, unknown>,
): { song?: { title: string; bpm: number; tablature: Tablature; tone: SongTone }; error?: string } => {
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    if (!title) return { error: 'Podaj tytuł utworu' };
    if (title.length > TITLE_MAX) return { error: `Tytuł może mieć najwyżej ${TITLE_MAX} znaków` };

    const bpm = Number(body.default_bpm);
    if (!isInt(bpm, BPM_MIN, BPM_MAX)) return { error: `BPM musi być liczbą od ${BPM_MIN} do ${BPM_MAX}` };

    const { tablature, error } = parseTablature(body.tablature);
    if (error || !tablature) return { error: error || 'Nieprawidłowa tabulatura' };

    // Brzmienie gitary (czyste / crunch / przester) i siła przesteru 0–100; brak = czyste.
    const rawTone = (body.tone ?? {}) as Record<string, unknown>;
    const type = TONE_TYPES.includes(rawTone.type as SongTone['type']) ? (rawTone.type as SongTone['type']) : 'clean';
    const gain = isInt(rawTone.gain, 0, 100) ? rawTone.gain : 50;

    return { song: { title, bpm, tablature, tone: { type, gain } } };
};
