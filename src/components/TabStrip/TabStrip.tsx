import { useEffect, useRef } from 'react';
import { Tablature } from 'types';
import { STRINGS, formatCell, playableNotes, stringColor } from 'player/music';
import { LoopRange } from 'player/usePlayer';
import styles from './TabStrip.module.scss';

interface TabStripProps {
    steps: Tablature;
    current: number;
    loop: LoopRange | null;
    onSeek: (index: number) => void;
    // Shift + kliknięcie: pętla od bieżącego kroku do klikniętego.
    onSelectLoop: (range: LoopRange) => void;
    // Ten sam układ strun co na gryfie: true = cienka struna e na górze.
    thinStringOnTop: boolean;
}

// Tabulatura pod gryfem w tym samym układzie strun co gryf; kursor jedzie z odtwarzaniem.
const TabStrip = ({ steps, current, loop, onSeek, onSelectLoop, thinStringOnTop }: TabStripProps) => {
    const strings = thinStringOnTop ? STRINGS : [...STRINGS].reverse();
    const scrollerRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const scroller = scrollerRef.current;
        const col = scroller?.querySelector<HTMLElement>(`[data-step="${current}"]`);
        if (!scroller || !col) return;
        const left = col.offsetLeft - scroller.clientWidth / 3;
        const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        scroller.scrollTo({ left: Math.max(0, left), behavior: reduce ? 'auto' : 'smooth' });
    }, [current]);

    return (
        <div className={styles.wrapper}>
            <div className={styles.names} aria-hidden="true">
                {strings.map((s) => (
                    <span key={s.number}>{s.name}</span>
                ))}
            </div>
            <div ref={scrollerRef} className={styles.scroller}>
                <div className={styles.lines} aria-hidden="true">
                    {strings.map((s) => (
                        <span key={s.number} />
                    ))}
                </div>
                {steps.map((step, i) => {
                    const notes = playableNotes(step);
                    const inLoop = loop && i >= loop.start && i <= loop.end;
                    return (
                        <button
                            key={i}
                            type="button"
                            data-step={i}
                            className={`${styles.column} ${i === current ? styles.current : ''} ${
                                inLoop ? styles.inLoop : ''
                            }`}
                            aria-label={`Krok ${i + 1}`}
                            aria-current={i === current ? 'step' : undefined}
                            onClick={(e) => {
                                if (e.shiftKey) {
                                    onSelectLoop({ start: Math.min(current, i), end: Math.max(current, i) });
                                } else {
                                    onSeek(i);
                                }
                            }}
                        >
                            {strings.map((s) => {
                                const n = notes.find((x) => x.guitarString === s.number);
                                return (
                                    <span
                                        key={s.number}
                                        className={styles.slot}
                                        style={n ? { color: stringColor(s.number) } : undefined}
                                    >
                                        {n ? formatCell(n) : ''}
                                    </span>
                                );
                            })}
                        </button>
                    );
                })}
            </div>
        </div>
    );
};

export default TabStrip;
