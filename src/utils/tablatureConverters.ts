import { getDurationValueFromSymbol, getSymbolFromDurationValue } from 'utils/durationMapper';
import { TabNote, Tablature } from 'types';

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
        const fret = formData[key];
        if (fret === '' || fret === '|') continue;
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
            guitarFret: parseInt(fret),
            duration,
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
                const value = `${note.guitarFret}`;
                formData[key] = value;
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
