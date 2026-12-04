import styles from 'components/TablatureEditor/TablatureEditor.module.scss';
import { useEffect } from 'react';
import { ChordPosition } from 'types';
import { TablatureActiveLineColumn } from 'types';
import { CELL_PATTERN, NUMBER_OF_FRETS } from 'player/music';

interface TablatureEditorProps {
    numberOfStrings: number;
    activeColumn: TablatureActiveLineColumn | null;
    tablatureLineIndex: number;
    setActiveColumn: React.Dispatch<React.SetStateAction<TablatureActiveLineColumn | null>>;
    isReversed?: boolean;
    insertChordPositions?: ChordPosition[];
    insertColumnDuration?: { value: string };
    onChangeTablatureData: (data: Record<string, string>) => void;
    onChangeDurationData: (data: Record<string, string>) => void;
    formData: Record<string, string>;
    setFormData: React.Dispatch<React.SetStateAction<Record<string, string>>>;
    formDataDuration: Record<string, string>;
    setFormDataDuration: React.Dispatch<React.SetStateAction<Record<string, string>>>;
    // Kolumna, która właśnie gra przy odsłuchu (numer kolumny w tej linii).
    playingColumn?: number | null;
}

const TablatureEditor: React.FC<TablatureEditorProps> = ({
    numberOfStrings,
    isReversed,
    insertChordPositions,
    insertColumnDuration,
    activeColumn,
    tablatureLineIndex,
    setActiveColumn,
    onChangeTablatureData,
    onChangeDurationData,
    formData,
    setFormData,
    formDataDuration,
    setFormDataDuration,
    playingColumn = null,
}) => {
    const stringsLabels = ['E', 'A', 'D', 'G', 'H', 'e'];
    const tablatureColumnNumber = activeColumn?.tablatureColumnNumber ?? null;
    const tablatureLineNumber = activeColumn?.tablatureLineNumber ?? null;

    useEffect(() => {
        return () => {
            setActiveColumn(null);
        };
    }, []);

    useEffect(() => {
        onChangeTablatureData(formData);
    }, [formData]);

    useEffect(() => {
        onChangeDurationData(formDataDuration);
    }, [formDataDuration]);

    useEffect(() => {
        if (
            insertColumnDuration &&
            activeColumn &&
            activeColumn?.tablatureColumnNumber !== null &&
            activeColumn.tablatureLineNumber === tablatureLineIndex
        ) {
            const keyDuration = `duration-${tablatureLineIndex}-${activeColumn.tablatureColumnNumber}`;
            const checkIfBarline =
                formData[`string-1-column-${activeColumn.tablatureColumnNumber}-line-${tablatureLineIndex}`] === '|';
            setFormDataDuration((prev) => ({
                ...prev,
                [keyDuration]: !checkIfBarline ? insertColumnDuration.value : '',
            }));
        }
    }, [insertColumnDuration]);

    useEffect(() => {
        if (
            insertChordPositions &&
            insertChordPositions.length > 0 &&
            activeColumn?.tablatureLineNumber === tablatureLineIndex
        ) {
            const newFormData: Record<string, string> = {};
            insertChordPositions.forEach((position) => {
                const stringIndex = position.guitarString;
                const fret = position.guitarFret;
                if (fret !== null) {
                    newFormData[`string-${stringIndex}-column-${tablatureColumnNumber}-line-${tablatureLineNumber}`] =
                        fret.toString();
                }
            });
            newFormData[`string-1-column-${tablatureColumnNumber}-line-${activeColumn?.tablatureLineNumber}`] === '|'
                ? insertDefaultDuration(true)
                : insertDefaultDuration();
            setFormData((prev) => ({ ...prev, ...newFormData }));
        } else if (
            insertChordPositions &&
            insertChordPositions.length === 0 &&
            activeColumn?.tablatureLineNumber === tablatureLineIndex
        ) {
            setFormData((prev) => {
                const newFormData: Record<string, string> = {};
                for (let i = 1; i <= numberOfStrings; i++) {
                    newFormData[`string-${i}-column-${tablatureColumnNumber}-line-${tablatureLineNumber}`] = '';
                }
                return { ...prev, ...newFormData };
            });
        }
    }, [insertChordPositions]);

    const insertDefaultDuration = (isBarline = false) => {
        if (activeColumn) {
            const durationKey = `duration-${tablatureLineIndex}-${activeColumn.tablatureColumnNumber}`;
            if (!formDataDuration[durationKey]) {
                setFormDataDuration((prev) => ({
                    ...prev,
                    [durationKey]: isBarline ? '' : '♩',
                }));
            } else if (formDataDuration[durationKey] && isBarline) {
                setFormDataDuration((prev) => ({
                    ...prev,
                    [durationKey]: '',
                }));
            }
        }
    };

    const handleTablatureInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const stringIndex = e.target.dataset.string;
        const tabColumnIndex = e.target.dataset.tabcolumn;
        const key = `string-${stringIndex}-column-${tabColumnIndex}-line-${tablatureLineIndex}`;
        const value = e.target.value.toLowerCase();

        // Próg 0–24, opcjonalnie z techniką jak w tabulaturach: h7, p5, /7, \5, 7b, 7b1, 7r, 7~, 7m, x.
        const digits = value.match(/\d+/);
        const isValid = value === '' || (CELL_PATTERN.test(value) && (!digits || +digits[0] <= NUMBER_OF_FRETS));
        if (!isValid) return;
        insertDefaultDuration();
        setFormData((prev) => ({
            ...prev,
            [key]: value,
        }));
    };

    // Strzałki przechodzą między komórkami tak, jak widać je na ekranie:
    // lewo/prawo po kolumnach (na końcu linii do sąsiedniej linii), góra/dół po strunach.
    const COLUMNS = 50;
    const handleTablatureKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (
            !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key) ||
            e.altKey ||
            e.ctrlKey ||
            e.metaKey
        ) {
            return;
        }
        let string = Number(e.currentTarget.dataset.string);
        let column = Number(e.currentTarget.dataset.tabcolumn);
        let line = tablatureLineIndex;
        // Struna wyżej na ekranie: przy cienkiej strunie na górze to mniejszy numer struny.
        const up = isReversed ? 1 : -1;
        if (e.key === 'ArrowUp') string += up;
        if (e.key === 'ArrowDown') string -= up;
        if (e.key === 'ArrowLeft') column -= 1;
        if (e.key === 'ArrowRight') column += 1;
        if (column < 1) {
            line -= 1;
            column = COLUMNS;
        }
        if (column > COLUMNS) {
            line += 1;
            column = 1;
        }
        if (string < 1 || string > numberOfStrings) return;
        const target = document.querySelector<HTMLInputElement>(
            `input[data-line="${line}"][data-string="${string}"][data-tabcolumn="${column}"]`,
        );
        if (!target) return;
        e.preventDefault();
        target.focus();
    };

    const handleTablatureInputClick = (e: React.FocusEvent<HTMLInputElement>) => {
        // Zaznaczamy zawartość, żeby nowa wartość od razu zastąpiła starą.
        e.target.select();
        e.preventDefault();
        setActiveColumn({
            tablatureLineNumber: tablatureLineIndex,
            tablatureColumnNumber: e.target.dataset.tabcolumn ?? null,
            tablatureString: e.target.dataset.string ? Number(e.target.dataset.string) : null,
        });
    };

    return (
        <div className={styles.tablatureEditorWrapper}>
            {Array.from({ length: numberOfStrings }, (_, i) => i)
                .map((i) => (isReversed ? i : numberOfStrings - 1 - i))
                .map((stringIndex) => (
                    <div
                        key={numberOfStrings - stringIndex}
                        className={styles.string}
                        data-string={numberOfStrings - stringIndex}
                    >
                        <span key={stringIndex + stringsLabels[stringIndex]} className={styles.stringLabel}>
                            {stringsLabels[stringIndex]}
                        </span>

                        {Array.from({ length: 50 }, (_, tabColumnIndex) => (
                            <div
                                key={tabColumnIndex + 1}
                                className={`${styles.tabCell} ${
                                    Number(tablatureColumnNumber) === tabColumnIndex + 1 &&
                                    tablatureLineNumber === tablatureLineIndex
                                        ? styles.activeTabColumn
                                        : ''
                                } ${playingColumn === tabColumnIndex + 1 ? styles.playingColumn : ''}`}
                                data-string={numberOfStrings - stringIndex}
                                data-tabcolumn={tabColumnIndex + 1}
                            >
                                {numberOfStrings - stringIndex === 1 && (
                                    <div
                                        className={styles.durationWrapper}
                                        key={`duration-${tablatureLineIndex}-${tabColumnIndex + 1}`}
                                    >
                                        <input
                                            id={`duration-${tabColumnIndex + 1}`}
                                            key={`duration-${tablatureLineIndex}-${tabColumnIndex + 1}`}
                                            aria-label="Column duration"
                                            tabIndex={-1}
                                            type="text"
                                            readOnly
                                            value={
                                                formDataDuration[
                                                    `duration-${tablatureLineIndex}-${tabColumnIndex + 1}`
                                                ] || ''
                                            }
                                            data-tabcolumn={tabColumnIndex + 1}
                                        />
                                    </div>
                                )}
                                <input
                                    id={`${numberOfStrings - stringIndex}-${tabColumnIndex + 1}`}
                                    type="text"
                                    key={`${numberOfStrings - stringIndex}-${tabColumnIndex + 1}`}
                                    data-string={numberOfStrings - stringIndex}
                                    data-tabcolumn={tabColumnIndex + 1}
                                    onChange={handleTablatureInputChange}
                                    value={
                                        formData[
                                            `string-${numberOfStrings - stringIndex}-column-${
                                                tabColumnIndex + 1
                                            }-line-${tablatureLineIndex}`
                                        ] || ''
                                    }
                                    readOnly={
                                        formData[
                                            `string-${numberOfStrings - stringIndex}-column-${
                                                tabColumnIndex + 1
                                            }-line-${tablatureLineIndex}`
                                        ] === '|'
                                    }
                                    maxLength={5}
                                    data-long={
                                        (
                                            formData[
                                                `string-${numberOfStrings - stringIndex}-column-${
                                                    tabColumnIndex + 1
                                                }-line-${tablatureLineIndex}`
                                            ] || ''
                                        ).length > 2 || undefined
                                    }
                                    aria-label={`Struna ${numberOfStrings - stringIndex}, kolumna ${
                                        tabColumnIndex + 1
                                    }`}
                                    onFocus={handleTablatureInputClick}
                                    onKeyDown={handleTablatureKeyDown}
                                    data-line={tablatureLineIndex}
                                ></input>
                            </div>
                        ))}
                    </div>
                ))}
        </div>
    );
};

export default TablatureEditor;
