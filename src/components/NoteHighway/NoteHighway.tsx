import { CSSProperties, useEffect, useMemo, useRef } from 'react';
import { getTransport, immediate } from 'tone';
import { Tablature } from 'types';
import { noteName, playableNotes, PPQ, stepDurationQuarters, stringColor, techniqueMark } from 'player/music';
import { LabelMode } from 'components/GuitarNeck/GuitarNeck';
import styles from './NoteHighway.module.scss';

// Ile sekund do przodu widać w pasie. Stały czas (a nie stała liczba taktów) sprawia,
// że przy szybkich utworach nuty są dalej od siebie i się nie nakładają.
const WINDOW_SECONDS = 1.8;

interface NoteHighwayProps {
    steps: Tablature;
    starts: number[];
    currentStep: number;
    isPlaying: boolean;
    // Ostatni krok pętli A–B: dalej nie pokazujemy, bo odtwarzanie wróci na początek pętli.
    loopEnd: number | null;
    bpm: number;
    // Te same kolumny co w gryfie, żeby każda nuta spadała dokładnie nad swój próg.
    columns: string;
    labelMode: LabelMode;
}

type HighwayNote = {
    key: string;
    start: number;
    // Odstęp do następnej nuty w tym samym miejscu (wysokość kostki, żeby się nie nakładały).
    gap: number;
    // Czas trwania dźwięku do narysowania jako cienki ogon nad kostką.
    length: number;
    string: number;
    fret: number;
    // Pusta struna (i stłumiona struna) to belka przez całą szerokość, jak w Rocksmicie.
    open: boolean;
    cross: boolean;
    mark: string;
    label: string;
    index: number;
    count: number;
    // Pusta struna: zakres progów, w którym jest teraz ręka (linia nie idzie przez cały gryf).
    zone: [number, number];
};

type Connector = {
    key: string;
    fromStart: number;
    fromFret: number;
    toStart: number;
    toFret: number;
    string: number;
    slide: boolean;
};

// Pas nadchodzących nut: nuty spadają w kolumnach swoich progów w stronę gryfu.
// Dolna krawędź pasa to chwila uderzenia, wysokość kapsuły to czas trwania dźwięku.
const NoteHighway = ({ steps, starts, currentStep, isPlaying, loopEnd, bpm, columns, labelMode }: NoteHighwayProps) => {
    const ref = useRef<HTMLDivElement>(null);
    const svgRef = useRef<SVGSVGElement>(null);
    const base = starts[currentStep] ?? 0;
    // Zestaw rysowanych nut przeliczamy co CHUNK kroków, a nie przy każdym dźwięku:
    // przeliczanie i przerysowanie przy każdej nucie gubiło klatki animacji (nuty „przycinały się”).
    const CHUNK = 16;
    const anchor = currentStep - (currentStep % CHUNK);
    const baseRef = useRef(base);
    baseRef.current = base;
    const windowTicks = Math.max(3 * PPQ, Math.min(12 * PPQ, Math.round(((WINDOW_SECONDS * bpm) / 60) * PPQ)));

    // Dla każdego kroku i struny: poprzednia nuta na tej strunie (początek ścieżek slide i legato).
    const previousOnString = useMemo(() => {
        const last: Record<number, { start: number; fret: number }> = {};
        return steps.map((step, i) => {
            const before = { ...last };
            playableNotes(step).forEach((n) => {
                if (n.technique !== 'dead') last[n.guitarString] = { start: starts[i] ?? 0, fret: n.guitarFret };
            });
            return before;
        });
    }, [steps, starts]);

    // Obszar ręki wokół kroku: progi grane w pobliżu (do 4 kroków w każdą stronę).
    const handZone = (i: number): [number, number] => {
        let lo = Infinity;
        let hi = -Infinity;
        for (let j = Math.max(0, i - 4); j <= Math.min(steps.length - 1, i + 4); j++) {
            playableNotes(steps[j]).forEach((n) => {
                if (n.guitarFret > 0 && n.technique !== 'dead') {
                    lo = Math.min(lo, n.guitarFret);
                    hi = Math.max(hi, n.guitarFret);
                }
            });
        }
        if (!Number.isFinite(lo)) return [1, 5];
        return [Math.max(1, lo - 1), Math.min(24, Math.max(hi + 1, lo + 3))];
    };

    const { notes, connectors } = useMemo(() => {
        const label = (string: number, fret: number) =>
            labelMode === 'note' ? noteName(string, fret) : labelMode === 'fret' ? String(fret) : '';
        const out: HighwayNote[] = [];
        const links: Connector[] = [];
        const last = Math.min(steps.length - 1, loopEnd ?? steps.length - 1);
        // Następny początek w tej samej kolumnie (próg) i dla pustych strun, żeby kapsuły się nie nakładały.
        const nextInColumn = new Map<string, number>();
        // Od początku paczki do momentu, który będzie widoczny, zanim zacznie się następna paczka.
        const endTick = (starts[Math.min(anchor + CHUNK, steps.length - 1)] ?? 0) + windowTicks + PPQ;
        let end = anchor;
        while (end <= last && starts[end] <= endTick) end++;
        for (let i = Math.min(end, last); i >= anchor; i--) {
            const played = playableNotes(steps[i]);
            const duration = Math.round(stepDurationQuarters(steps[i]) * PPQ);
            played.forEach((n, k) => {
                const open = n.guitarFret === 0 || n.technique === 'dead';
                const column = open ? `open-${n.guitarString}` : `fret-${n.guitarFret}`;
                const next = nextInColumn.get(column);
                const gap = next !== undefined ? next - starts[i] : 4 * PPQ;
                // Ogon pokazuje prawdziwe wybrzmiewanie (z importu), ale nie dalej niż do następnej nuty w tym miejscu.
                const ring = Math.max(duration, Math.round((n.sustain ?? 0) * PPQ));
                const length = Math.max(1, Math.min(ring, gap));
                const sameFret = played.filter((m) => m.guitarFret === n.guitarFret && m.guitarFret !== 0);
                const openStrings = played.filter((m) => m.guitarFret === 0 || m.technique === 'dead');
                out.push({
                    key: `${i}-${k}`,
                    start: starts[i],
                    gap,
                    length,
                    string: n.guitarString,
                    fret: n.guitarFret,
                    open,
                    cross: open && (n.technique === 'mute' || n.technique === 'dead'),
                    mark:
                        n.technique && n.technique !== 'dead' && !(open && n.technique === 'mute')
                            ? techniqueMark(n)
                            : '',
                    label: open ? '' : label(n.guitarString, n.guitarFret),
                    index: open ? openStrings.indexOf(n) : sameFret.indexOf(n),
                    count: open ? openStrings.length : Math.max(1, sameFret.length),
                    zone: open ? handZone(i) : [n.guitarFret, n.guitarFret],
                });
                const isSlide = n.technique === 'slideUp' || n.technique === 'slideDown';
                if (isSlide) {
                    const prev = previousOnString[i]?.[n.guitarString];
                    if (prev) {
                        links.push({
                            key: `l-${i}-${k}`,
                            fromStart: prev.start,
                            fromFret: prev.fret,
                            toStart: starts[i],
                            toFret: n.guitarFret,
                            string: n.guitarString,
                            slide: isSlide,
                        });
                    }
                }
            });
            played.forEach((n) => {
                const open = n.guitarFret === 0 || n.technique === 'dead';
                nextInColumn.set(open ? `open-${n.guitarString}` : `fret-${n.guitarFret}`, starts[i]);
            });
        }
        return { notes: out, connectors: links };
    }, [steps, starts, anchor, loopEnd, windowTicks, labelMode, previousOnString]);

    // Delikatne linie taktów (co 4 ćwierćnuty), żeby było widać rytm bez zaśmiecania pasa.
    const beats = useMemo(() => {
        const bar = 4 * PPQ;
        const from = starts[anchor] ?? 0;
        const to = (starts[Math.min(anchor + CHUNK, steps.length - 1)] ?? from) + windowTicks;
        const first = Math.ceil(from / bar);
        return Array.from({ length: Math.ceil((to - from) / bar) + 2 }, (_, k) => (first + k) * bar);
    }, [starts, anchor, steps.length, windowTicks]);

    // Pozycje liczymy z zegara odtwarzacza w każdej klatce, więc obraz nie rozjeżdża się z dźwiękiem.
    useEffect(() => {
        let frame = 0;
        const draw = () => {
            const el = ref.current;
            if (el) {
                const transport = getTransport();
                const running = isPlaying && transport.state === 'started';
                const now = running ? transport.getTicksAtTime(immediate()) : baseRef.current;
                const height = el.clientHeight;
                const scale = height / windowTicks;
                el.querySelectorAll<HTMLElement>('[data-start]').forEach((node) => {
                    const start = Number(node.dataset.start);
                    const length = Number(node.dataset.length || 0);
                    node.style.transform = `translateY(${-(start - now) * scale}px)`;
                    if (node.dataset.gap) {
                        // Kostka: stała wysokość, niższa tylko wtedy, gdy następna nuta w tym miejscu jest blisko.
                        const max = node.dataset.open ? 6 : 16;
                        const min = node.dataset.open ? 3 : 10;
                        const h = Math.max(min, Math.min(max, Number(node.dataset.gap) * scale - 3));
                        node.style.height = `${h}px`;
                        node.dataset.small = h < 14 ? '1' : '';
                    }
                    if (node.dataset.tail) {
                        // Ogon dłuższego dźwięku nad kostką.
                        const h = Number(node.dataset.tail) * scale - 18;
                        node.style.height = `${Math.max(0, h)}px`;
                        node.style.display = h > 6 ? '' : 'none';
                    }
                    node.style.opacity = start + Math.max(length, 1) <= now ? '0' : '1';
                });
                // Ścieżki slide i legato: od dolnej krawędzi nuty startowej do dolnej krawędzi docelowej.
                const svg = svgRef.current;
                if (svg) {
                    const lanes = el.querySelectorAll<HTMLElement>('[data-lane]');
                    const centerX = (fret: number) => {
                        const lane = lanes[fret + 1];
                        return lane ? lane.offsetLeft + lane.offsetWidth / 2 : 0;
                    };
                    svg.querySelectorAll<SVGPathElement>('path[data-from]').forEach((path) => {
                        const x1 = centerX(Number(path.dataset.fromFret));
                        const x2 = centerX(Number(path.dataset.toFret));
                        const y1 = height - (Number(path.dataset.from) - now) * scale - 8;
                        const y2 = height - (Number(path.dataset.to) - now) * scale - 8;
                        const mid = (y1 + y2) / 2;
                        path.setAttribute('d', `M ${x1} ${y1} C ${x1} ${mid}, ${x2} ${mid}, ${x2} ${y2}`);
                        path.style.opacity = Number(path.dataset.to) <= now ? '0' : '1';
                    });
                }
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
        // Przy odtwarzaniu pętla klatek działa bez przerwy; przy pauzie przerysowujemy po zmianie kroku.
    }, [isPlaying, isPlaying ? 0 : base, notes, connectors, beats, windowTicks]);

    // Elementy pasa tworzymy tylko przy zmianie paczki nut, a nie przy każdym kroku.
    const content = useMemo(
        () => (
            <>
                {columns.split(' ').map((_, c) => (
                    <span key={`lane-${c}`} data-lane className={styles.lane} style={{ gridColumn: c + 1 }} />
                ))}
                {beats.map((tick) => (
                    <span key={`beat-${tick}`} data-start={tick} className={styles.beat} />
                ))}
                <svg ref={svgRef} className={styles.paths}>
                    {connectors.map((c) => (
                        <path
                            key={c.key}
                            data-from={c.fromStart}
                            data-to={c.toStart}
                            data-from-fret={c.fromFret}
                            data-to-fret={c.toFret}
                            className={styles.slidePath}
                            style={{ stroke: stringColor(c.string) }}
                        />
                    ))}
                </svg>
                {notes.map((n) =>
                    n.open ? (
                        <span
                            key={n.key}
                            data-start={n.start}
                            data-gap={n.gap}
                            data-open="1"
                            className={`${styles.openNote} ${n.cross ? styles.crossed : ''}`}
                            style={
                                {
                                    gridColumn: `${n.zone[0] + 2} / ${n.zone[1] + 3}`,
                                    '--color': stringColor(n.string),
                                    '--index': n.index,
                                } as CSSProperties
                            }
                        >
                            {n.cross &&
                                [0, 1, 2, 3].map((k) => (
                                    <i key={k} className={styles.cross}>
                                        ✕
                                    </i>
                                ))}
                        </span>
                    ) : (
                        [
                            <span
                                key={`${n.key}-tail`}
                                data-start={n.start}
                                data-tail={n.length}
                                data-length={n.length}
                                className={styles.tail}
                                style={{ gridColumn: n.fret + 2, '--color': stringColor(n.string) } as CSSProperties}
                            />,
                            <span
                                key={n.key}
                                data-start={n.start}
                                data-gap={n.gap}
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
                                <span className={styles.text}>
                                    {n.label}
                                    {n.mark && <i className={styles.mark}>{n.mark}</i>}
                                </span>
                            </span>,
                        ]
                    ),
                )}
            </>
        ),
        [notes, connectors, beats, columns],
    );

    return (
        <div ref={ref} className={styles.highway} style={{ gridTemplateColumns: columns }} aria-hidden="true">
            {content}
        </div>
    );
};

export default NoteHighway;
