import { CSSProperties, useEffect, useMemo, useRef } from 'react';
import { getTransport, immediate } from 'tone';
import { Tablature } from 'types';
import { noteName, playableNotes, PPQ, stepDurationQuarters, stringColor, techniqueMark } from 'player/music';
import { LabelMode } from 'components/GuitarNeck/GuitarNeck';
import styles from './NoteHighway.module.scss';

// Ile ćwierćnut do przodu widać w pasie (2 takty 4/4).
const WINDOW_QUARTERS = 8;
const WINDOW_TICKS = WINDOW_QUARTERS * PPQ;

interface NoteHighwayProps {
    steps: Tablature;
    starts: number[];
    currentStep: number;
    isPlaying: boolean;
    // Ostatni krok pętli A–B: dalej nie pokazujemy, bo odtwarzanie wróci na początek pętli.
    loopEnd: number | null;
    // Te same kolumny co w gryfie, żeby każda nuta spadała dokładnie nad swój próg.
    columns: string;
    labelMode: LabelMode;
}

// Pas nadchodzących nut: nuty spadają w kolumnach swoich progów w stronę gryfu.
// Dolna krawędź pasa to chwila uderzenia, wysokość kapsuły to czas trwania dźwięku.
const NoteHighway = ({ steps, starts, currentStep, isPlaying, loopEnd, columns, labelMode }: NoteHighwayProps) => {
    const ref = useRef<HTMLDivElement>(null);
    const base = starts[currentStep] ?? 0;

    const notes = useMemo(() => {
        const out: {
            key: string;
            start: number;
            length: number;
            string: number;
            fret: number;
            mark: string;
            dead: boolean;
            index: number;
            count: number;
        }[] = [];
        const last = Math.min(steps.length - 1, loopEnd ?? steps.length - 1);
        for (let i = currentStep; i <= last; i++) {
            if (starts[i] - base > WINDOW_TICKS + PPQ) break;
            const played = playableNotes(steps[i]);
            const length = Math.round(stepDurationQuarters(steps[i]) * PPQ);
            played.forEach((n, k) => {
                const sameFret = played.filter((m) => m.guitarFret === n.guitarFret);
                out.push({
                    key: `${i}-${k}`,
                    start: starts[i],
                    length,
                    string: n.guitarString,
                    fret: n.guitarFret,
                    mark: n.technique && n.technique !== 'dead' ? techniqueMark(n) : '',
                    dead: n.technique === 'dead',
                    index: sameFret.indexOf(n),
                    count: sameFret.length,
                });
            });
        }
        return out;
    }, [steps, starts, currentStep, loopEnd, base]);

    // Linie ćwierćnut (mocniejsze na początku taktu), żeby było widać, za ile trzeba zagrać.
    const beats = useMemo(() => {
        const first = Math.ceil(base / PPQ);
        return Array.from({ length: WINDOW_QUARTERS + 2 }, (_, k) => (first + k) * PPQ);
    }, [base]);

    // Pozycje liczymy z zegara odtwarzacza w każdej klatce, więc obraz nie rozjeżdża się z dźwiękiem.
    useEffect(() => {
        let frame = 0;
        const draw = () => {
            const el = ref.current;
            if (el) {
                const transport = getTransport();
                const running = isPlaying && transport.state === 'started';
                const now = running ? transport.getTicksAtTime(immediate()) : base;
                const scale = el.clientHeight / WINDOW_TICKS;
                el.querySelectorAll<HTMLElement>('[data-start]').forEach((node) => {
                    const start = Number(node.dataset.start);
                    const length = Number(node.dataset.length || 0);
                    node.style.transform = `translateY(${-(start - now) * scale}px)`;
                    if (length) node.style.height = `${Math.max(18, length * scale - 4)}px`;
                    node.style.opacity = start + length <= now ? '0' : '1';
                });
            }
            if (isPlaying) frame = requestAnimationFrame(draw);
        };
        draw();
        const onResize = () => draw();
        window.addEventListener('resize', onResize);
        return () => {
            cancelAnimationFrame(frame);
            window.removeEventListener('resize', onResize);
        };
    }, [isPlaying, base, notes, beats]);

    const label = (string: number, fret: number) =>
        labelMode === 'note' ? noteName(string, fret) : labelMode === 'fret' ? String(fret) : '';

    return (
        <div ref={ref} className={styles.highway} style={{ gridTemplateColumns: columns }} aria-hidden="true">
            {columns.split(' ').map((_, c) => (
                <span key={`lane-${c}`} className={styles.lane} style={{ gridColumn: c + 1 }} />
            ))}
            {beats.map((tick) => (
                <span
                    key={`beat-${tick}`}
                    data-start={tick}
                    className={`${styles.beat} ${tick % (4 * PPQ) === 0 ? styles.bar : ''}`}
                />
            ))}
            {notes.map((n) => (
                <span
                    key={n.key}
                    data-start={n.start}
                    data-length={n.length}
                    className={styles.note}
                    style={
                        {
                            gridColumn: n.fret + 2,
                            '--color': stringColor(n.string),
                            '--count': n.count,
                            '--index': n.index,
                        } as CSSProperties
                    }
                >
                    {n.dead ? 'x' : label(n.string, n.fret)}
                    {n.mark && <i className={styles.mark}>{n.mark}</i>}
                </span>
            ))}
        </div>
    );
};

export default NoteHighway;
