import { CSSProperties, useEffect, useMemo, useRef } from 'react';
import { TabNote } from 'types';
import NoteHighway from 'components/NoteHighway/NoteHighway';
import {
    NUMBER_OF_FRETS,
    STRINGS,
    noteName,
    playableNotes,
    stringColor,
    techniqueMark,
    techniqueName,
} from 'player/music';
import styles from './GuitarNeck.module.scss';

export type LabelMode = 'note' | 'fret' | 'none';

interface GuitarNeckProps {
    current: TabNote[] | undefined;
    next: TabNote[] | undefined;
    orientation: 'horizontal' | 'vertical';
    labelMode: LabelMode;
    // true = cienka struna e na górze (jak w tabulaturze), false = gruba E na górze (widok z góry na gitarę).
    // Pionowo: true = cienka struna po lewej.
    thinStringOnTop: boolean;
    // Cały gryf na szerokość ekranu, bez przewijania (telefon obrócony na bok).
    fit?: boolean;
    // Dane do pasa nadchodzących nut nad gryfem (tylko w poziomie). Brak = bez pasa.
    highway?: {
        steps: TabNote[][];
        starts: number[];
        currentStep: number;
        isPlaying: boolean;
        loopEnd: number | null;
        bpm: number;
    };
}

const SINGLE_MARKS = [3, 5, 7, 9, 15, 17, 19, 21];
const DOUBLE_MARKS = [12, 24];
const THICKNESS = [1.4, 1.8, 2.3, 2.8, 3.4, 4];

// Progi zwężają się w stronę korpusu jak w prawdziwej gitarze, ale łagodniej,
// żeby na najwyższych progach zmieściła się kropka nuty.
// W trybie „cały gryf” zwężamy jeszcze łagodniej, bo wysokie progi na telefonie są i tak wąskie.
const fretSize = (fret: number, fit = false) => Math.pow(2, (-(fret - 1) / 12) * (fit ? 0.35 : 0.6));

const GuitarNeck = ({
    current,
    next,
    orientation,
    labelMode,
    thinStringOnTop,
    fit = false,
    highway,
}: GuitarNeckProps) => {
    const scrollerRef = useRef<HTMLDivElement>(null);
    const vertical = orientation === 'vertical';

    const currentNotes = playableNotes(current);
    const nextNotes = playableNotes(next);
    const activeStrings = new Set(currentNotes.map((n) => n.guitarString));
    const nextStrings = new Set(nextNotes.map((n) => n.guitarString));

    // Kolejność strun na ekranie według ustawienia „Układ strun” (to samo w tabulaturze i edytorze).
    const stringOrder = useMemo(() => (thinStringOnTop ? STRINGS : [...STRINGS].reverse()), [thinStringOnTop]);

    const frets = Array.from({ length: NUMBER_OF_FRETS + 1 }, (_, f) => f);
    const tracks = frets
        .slice(1)
        .map((f) => `${fretSize(f, fit).toFixed(3)}fr`)
        .join(' ');

    const horizontalColumns = fit ? `22px 30px ${tracks}` : `32px 48px ${tracks}`;

    const gridStyle: CSSProperties = vertical
        ? {
              gridTemplateColumns: `28px repeat(${STRINGS.length}, minmax(0, 1fr))`,
              gridTemplateRows: `28px 48px ${frets
                  .slice(1)
                  .map((f) => `${Math.max(38, Math.round(58 * fretSize(f)))}px`)
                  .join(' ')}`,
          }
        : fit
        ? {
              gridTemplateColumns: `22px 30px ${tracks}`,
              gridTemplateRows: `repeat(${STRINGS.length}, minmax(0, 1fr)) 18px`,
          }
        : {
              gridTemplateColumns: `32px 48px ${tracks}`,
              gridTemplateRows: `repeat(${STRINGS.length}, 42px) 26px`,
          };

    // Gryf sam podjeżdża tak, żeby bieżąca nuta była widoczna (na telefonie i węższych ekranach).
    const focusFret = currentNotes.length ? Math.max(...currentNotes.map((n) => n.guitarFret)) : null;
    useEffect(() => {
        const scroller = scrollerRef.current;
        if (!scroller || focusFret === null) return;
        const cell = scroller.querySelector<HTMLElement>(`[data-fret-axis="${focusFret}"]`);
        if (!cell) return;
        const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (vertical) {
            const top = cell.offsetTop - scroller.clientHeight / 2 + cell.offsetHeight / 2;
            scroller.scrollTo({ top: Math.max(0, top), behavior: reduce ? 'auto' : 'smooth' });
        } else {
            const left = cell.offsetLeft - scroller.clientWidth / 2 + cell.offsetWidth / 2;
            scroller.scrollTo({ left: Math.max(0, left), behavior: reduce ? 'auto' : 'smooth' });
        }
    }, [focusFret, vertical]);

    const place = (stringPos: number, fret: number): CSSProperties =>
        vertical ? { gridColumn: stringPos + 2, gridRow: fret + 2 } : { gridRow: stringPos + 1, gridColumn: fret + 2 };

    const label = (stringNumber: number, fret: number) =>
        labelMode === 'note' ? noteName(stringNumber, fret) : labelMode === 'fret' ? String(fret) : '';

    return (
        <div
            ref={scrollerRef}
            className={`${styles.scroller} ${vertical ? styles.vertical : styles.horizontal} ${fit ? styles.fit : ''}`}
            role="img"
            aria-label={
                currentNotes.length
                    ? `Gryf: zagraj ${currentNotes
                          .map(
                              (n) =>
                                  `${noteName(n.guitarString, n.guitarFret)} na strunie ${n.guitarString}, próg ${
                                      n.guitarFret
                                  }${n.technique ? `, ${techniqueName(n)}` : ''}`,
                          )
                          .join('; ')}`
                    : 'Gryf: pauza'
            }
        >
            {highway && !vertical && (
                <div className={styles.highwayWrap}>
                    <NoteHighway {...highway} columns={horizontalColumns} labelMode={labelMode} />
                </div>
            )}
            <div className={styles.neck} style={gridStyle}>
                {/* Kropki na gryfie jak na prawdziwej gitarze: 3, 5, 7, 9, 15, 17, 19, 21, podwójne na 12 i 24.
                    Są pierwsze w kodzie, więc struny i nuty rysują się nad nimi. */}
                {[...SINGLE_MARKS, ...DOUBLE_MARKS].map((f) => (
                    <span
                        key={`inlay-${f}`}
                        className={`${styles.inlay} ${DOUBLE_MARKS.includes(f) ? styles.inlayDouble : ''}`}
                        style={
                            vertical
                                ? { gridColumn: `2 / span ${STRINGS.length}`, gridRow: f + 2 }
                                : { gridRow: `1 / span ${STRINGS.length}`, gridColumn: f + 2 }
                        }
                        aria-hidden="true"
                    >
                        <i />
                        {DOUBLE_MARKS.includes(f) && <i />}
                    </span>
                ))}
                {stringOrder.map((s, pos) => {
                    const active = activeStrings.has(s.number);
                    // Struny zawsze w swoich kolorach (żeby było wiadomo, który kolor to która struna):
                    // przygaszone w spoczynku, jaśniejsze tuż przed zagraniem, pełne z poświatą przy grze.
                    const tone = active ? 100 : nextStrings.has(s.number) ? 65 : 38;
                    const vars = {
                        '--string-color': `color-mix(in srgb, ${stringColor(s.number)} ${tone}%, #5c5854)`,
                        '--thick': `${THICKNESS[s.number - 1]}px`,
                        '--glow': active ? `0 0 10px ${stringColor(s.number)}` : 'none',
                    } as CSSProperties;
                    return [
                        <span
                            key={`name-${s.number}`}
                            className={styles.stringName}
                            style={{
                                ...(vertical
                                    ? { gridColumn: pos + 2, gridRow: 1 }
                                    : { gridRow: pos + 1, gridColumn: 1 }),
                                color: stringColor(s.number),
                                opacity: active ? 1 : 0.7,
                            }}
                        >
                            {s.name}
                        </span>,
                        ...frets.map((f) => {
                            const cur = currentNotes.find((n) => n.guitarString === s.number && n.guitarFret === f);
                            const nxt = nextNotes.find((n) => n.guitarString === s.number && n.guitarFret === f);
                            return (
                                <div
                                    key={`${s.number}-${f}`}
                                    className={`${styles.cell} ${f === 0 ? styles.nut : ''}`}
                                    style={{ ...place(pos, f), ...vars }}
                                >
                                    {cur && (
                                        <span
                                            className={styles.current}
                                            style={{
                                                background: stringColor(s.number),
                                                boxShadow: `0 0 0 6px color-mix(in srgb, ${stringColor(
                                                    s.number,
                                                )} 20%, transparent), 0 0 26px ${stringColor(s.number)}`,
                                            }}
                                        >
                                            {cur.technique === 'dead' ? 'x' : label(s.number, f)}
                                            {cur.technique && cur.technique !== 'dead' && (
                                                <i className={styles.tech}>{techniqueMark(cur)}</i>
                                            )}
                                        </span>
                                    )}
                                    {!cur && nxt && (
                                        <span
                                            className={styles.next}
                                            style={{ borderColor: stringColor(s.number), color: stringColor(s.number) }}
                                        >
                                            {nxt.technique === 'dead' ? 'x' : label(s.number, f)}
                                            {nxt.technique && nxt.technique !== 'dead' && (
                                                <i className={styles.tech}>{techniqueMark(nxt)}</i>
                                            )}
                                        </span>
                                    )}
                                </div>
                            );
                        }),
                    ];
                })}
                {frets.map((f) => (
                    <span
                        key={`axis-${f}`}
                        data-fret-axis={f}
                        className={`${styles.axis} ${
                            SINGLE_MARKS.includes(f) || DOUBLE_MARKS.includes(f) ? styles.marked : ''
                        }`}
                        style={
                            vertical
                                ? { gridColumn: 1, gridRow: f + 2 }
                                : { gridRow: STRINGS.length + 1, gridColumn: f + 2 }
                        }
                    >
                        {f}
                        {DOUBLE_MARKS.includes(f) && <i className={styles.doubleDot} aria-hidden="true" />}
                    </span>
                ))}
            </div>
        </div>
    );
};

export default GuitarNeck;
