import { getDurationValueFromSymbol, getSymbolFromDurationValue } from 'utils/durationMapper';
import { TabNote, Tablature } from 'types';
import { formatCell, parseCell } from 'player/music';

type FormDataMap = Record<string, string>;

function parseFormDataKey(key: string) {
    const match = key.match(/^string-(\d+)-column-(\d+)-line-(\d+)$/);
    if (!match) return null;
    return {
        stringIndex: parseInt(match[1]),
        columnIndex: parseInt(match[2]),
        lineIndex: parseInt(match[3]),
    };
}

export type TabPosition = { line: number; column: number };

// Dane nuty, których nie da się zapisać w komórce edytora (wybrzmiewanie i przebieg podciągnięcia
// z importu Rocksmitha). Pamiętamy je przy komórce; jeśli jej treść się nie zmieni, wracają przy zapisie.
type NoteExtras = { value: string; sustain?: number; bendPoints?: [number, number][] };
const noteExtras = new Map<string, NoteExtras>();
export const clearNoteExtras = () => noteExtras.clear();

export const convertFormDataToTablature = (formData: FormDataMap, formDataDuration: FormDataMap): Tablature =>
    convertFormDataWithPositions(formData, formDataDuration).tablature;

// To samo co wyżej, ale dodatkowo zwraca, z której linii i kolumny edytora pochodzi każdy krok
// (do podświetlania grającej kolumny przy odsłuchu).
export const convertFormDataWithPositions = (
    formData: FormDataMap,
    formDataDuration: FormDataMap,
): { tablature: Tablature; positions: TabPosition[] } => {
    const linesMap: Map<number, Map<number, TabNote[]>> = new Map();
    for (const key in formData) {
        const parsed = parseFormDataKey(key);
        if (!parsed) continue;
        const { stringIndex, columnIndex, lineIndex } = parsed;
        // Komórka: numer progu, opcjonalnie z techniką (h7, 7b, x...). Kreska taktowa i puste pola pomijamy.
        const cell = parseCell(formData[key]);
        if (!cell) continue;
        const extras = noteExtras.get(key);
        const kept = extras && extras.value === formData[key] ? extras : undefined;
        const durationKey = `duration-${lineIndex}-${columnIndex}`;
        const durationSymbol = formDataDuration[durationKey];
        const duration = durationSymbol ? getDurationValueFromSymbol(durationSymbol) ?? durationSymbol : '4n';
        let columnsMap = linesMap.get(lineIndex);
        if (!columnsMap) {
            columnsMap = new Map();
            linesMap.set(lineIndex, columnsMap);
        }
        let notesArr = columnsMap.get(columnIndex);
        if (!notesArr) {
            notesArr = [];
            columnsMap.set(columnIndex, notesArr);
        }
        notesArr.push({
            guitarString: stringIndex,
            guitarFret: cell.fret,
            duration,
            ...(cell.technique ? { technique: cell.technique } : {}),
            ...(cell.bend ? { bend: cell.bend } : {}),
            ...(cell.vibrato ? { vibrato: true } : {}),
            ...(kept?.sustain ? { sustain: kept.sustain } : {}),
            ...(kept?.bendPoints && cell.technique === 'bend' ? { bendPoints: kept.bendPoints } : {}),
        });
    }

    const tablature: Tablature = [];
    const positions: TabPosition[] = [];
    // Wszystkie linie po kolei. Wcześniej pętla szła po liniach 0-5, więc przy zapisie
    // ginęło wszystko od 6. linii edytora (linie są numerowane od 1).
    const lineNumbers = Array.from(linesMap.keys()).sort((a, b) => a - b);
    for (const line of lineNumbers) {
        const columnsMap = linesMap.get(line) || new Map<number, TabNote[]>();
        const maxColumn = columnsMap.size > 0 ? Math.max(...Array.from(columnsMap.keys())) : 0;
        for (let i = 1; i <= maxColumn; i++) {
            const step = columnsMap.get(i);
            if (step && step.length > 0) {
                tablature.push(step);
                positions.push({ line, column: i });
            } else {
                const durationKey = `duration-${line}-${i}`;
                const durationSymbol = formDataDuration[durationKey];
                if (durationSymbol) {
                    const duration = getDurationValueFromSymbol(durationSymbol);
                    tablature.push([
                        {
                            rest: true,
                            duration,
                        },
                    ]);
                    positions.push({ line, column: i });
                }
            }
        }
    }
    return { tablature, positions };
};

export const convertTablatureToFormData = (
    tablature: Tablature,
): { formData: FormDataMap; formDataDuration: FormDataMap } => {
    const formData: FormDataMap = {};
    const formDataDuration: FormDataMap = {};
    noteExtras.clear();
    let lineNumber = 1;
    let columnIndex = 1;
    tablature.forEach((step: TabNote[]) => {
        step.forEach((note) => {
            if (columnIndex > 50) {
                lineNumber++;
                columnIndex = 1;
            }
            const col = `column-${columnIndex}`;
            const line = `line-${lineNumber}`;
            if (!('rest' in note && note.rest)) {
                const key = `string-${note.guitarString}-${col}-${line}`;
                const played = note as Extract<TabNote, { guitarString: number }>;
                const value = formatCell(played);
                formData[key] = value;
                if (played.sustain || played.bendPoints) {
                    noteExtras.set(key, { value, sustain: played.sustain, bendPoints: played.bendPoints });
                }
            }
            const durationSymbol = getSymbolFromDurationValue(note.duration);
            if (durationSymbol) {
                const durationKey = `duration-${lineNumber}-${columnIndex}`;
                formDataDuration[durationKey] = durationSymbol;
            }
        });
        columnIndex++;
    });

    return { formData, formDataDuration };
};
