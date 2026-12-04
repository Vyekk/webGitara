import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getDraw, getTransport, now, start as startAudio, Volume } from 'tone';
import { SongTone, Tablature } from 'types';
import { setupSamplePlayer, disposeSamplePlayer, playNote, playClick, disposeClick, setTone } from 'utils/playNote';
import { buildTimeline, playableNotes, PPQ, previousFrets, stepDurationQuarters } from './music';

export const BPM_MIN = 30;
export const BPM_MAX = 300;
const BEATS_PER_BAR = 4;

export type LoopRange = { start: number; end: number };
export type Trainer = { enabled: boolean; increment: number; target: number };

const clampBpm = (bpm: number) => Math.min(BPM_MAX, Math.max(BPM_MIN, Math.round(bpm)));

// Odtwarzacz utworu oparty na zegarze Tone.js (Transport): kroki, metronom, odliczanie,
// pętla A–B i trener tempa są zaplanowane na jednej osi czasu, więc rytm się nie rozjeżdża.
export function usePlayer(tablature: Tablature | null, defaultBpm: number, tone?: SongTone) {
    const [currentStep, setCurrentStep] = useState(0);
    const [isPlaying, setIsPlaying] = useState(false);
    const [countInBeat, setCountInBeat] = useState<number | null>(null);
    const [bpm, setBpmState] = useState(defaultBpm);
    const [isMuted, setIsMuted] = useState(false);
    const [metronome, setMetronome] = useState(false);
    const [countIn, setCountIn] = useState(true);
    const [loop, setLoop] = useState<LoopRange | null>(null);
    const [trainer, setTrainer] = useState<Trainer>({ enabled: false, increment: 5, target: defaultBpm });
    const [isReady, setIsReady] = useState(false);

    const volumeRef = useRef<Volume | null>(null);
    const readyRef = useRef<Promise<void> | null>(null);
    const bpmRef = useRef(bpm);
    const trainerRef = useRef(trainer);
    const loopRef = useRef(loop);
    const countInTimers = useRef<number[]>([]);
    const metronomeId = useRef<number | null>(null);
    const loopPasses = useRef(0);

    bpmRef.current = bpm;
    trainerRef.current = trainer;
    loopRef.current = loop;

    const steps = useMemo(() => tablature ?? [], [tablature]);
    const timeline = useMemo(() => buildTimeline(steps), [steps]);
    // Poprzedni próg na każdej strunie przed danym krokiem (start slide'ów).
    const before = useMemo(() => previousFrets(steps), [steps]);
    const lastStep = Math.max(0, steps.length - 1);

    // Dźwięk: samplery strun i głośność; sprzątanie przy wyjściu z widoku.
    useEffect(() => {
        const volume = new Volume(0).toDestination();
        volumeRef.current = volume;
        readyRef.current = setupSamplePlayer(volume);
        readyRef.current.then(() => setIsReady(true)).catch((e) => console.error('Nie udało się wczytać próbek:', e));
        return () => {
            const transport = getTransport();
            transport.stop();
            transport.cancel();
            transport.loop = false;
            countInTimers.current.forEach((t) => window.clearTimeout(t));
            disposeSamplePlayer();
            disposeClick();
            volume.dispose();
            volumeRef.current = null;
        };
    }, []);

    // Nowy utwór albo zmiana domyślnego tempa: wracamy na początek.
    useEffect(() => {
        setBpmState(clampBpm(defaultBpm));
        setTrainer((t) => ({ ...t, target: clampBpm(defaultBpm) }));
        setLoop(null);
        setCurrentStep(0);
    }, [steps, defaultBpm]);

    useEffect(() => {
        getTransport().bpm.value = bpm;
    }, [bpm]);

    // Brzmienie (czyste / przester): przełączamy łańcuch efektów, gdy próbki są gotowe.
    useEffect(() => {
        if (isReady) setTone(tone);
    }, [isReady, tone?.type, tone?.gain]);

    useEffect(() => {
        if (volumeRef.current) volumeRef.current.mute = isMuted;
    }, [isMuted]);

    // Plan kroków utworu na osi czasu.
    useEffect(() => {
        const transport = getTransport();
        const draw = getDraw();
        transport.stop();
        transport.cancel();
        transport.PPQ = PPQ;
        setIsPlaying(false);

        steps.forEach((step, index) => {
            transport.schedule((time) => {
                const seconds = (stepDurationQuarters(step) * 60) / bpmRef.current;
                // Gra „po ludzku”: akord uderzany od grubej struny z kilkumilisekundowym przesunięciem,
                // każde uderzenie z lekko inną siłą.
                playableNotes(step)
                    .slice()
                    .sort((x, y) => y.guitarString - x.guitarString)
                    .forEach((n, k) =>
                        playNote(
                            n.guitarString,
                            n.guitarFret,
                            // Wybrzmiewanie z pliku może być dłuższe niż krok (dźwięk trzymany pod kolejnymi).
                            Math.max(seconds, ((n.sustain ?? 0) * 60) / bpmRef.current),
                            time + k * 0.007,
                            {
                                technique: n.technique,
                                bend: n.bend,
                                bendPoints: n.bendPoints,
                                vibrato: n.vibrato,
                                fromFret: before[index]?.[n.guitarString],
                                velocity: 0.82 + Math.random() * 0.18,
                            },
                        ),
                    );
                const range = loopRef.current;
                if (range && index === range.start) {
                    // Trener tempa: po każdym pełnym przejściu pętli szybciej, aż do celu.
                    if (loopPasses.current > 0) {
                        const tr = trainerRef.current;
                        if (tr.enabled && bpmRef.current < tr.target) {
                            const next = Math.min(tr.target, bpmRef.current + tr.increment);
                            draw.schedule(() => setBpmState(next), time);
                        }
                    }
                    loopPasses.current += 1;
                }
                draw.schedule(() => setCurrentStep(index), time);
            }, `${timeline.starts[index]}i`);
        });

        // Koniec utworu (bez pętli): zatrzymanie na ostatnim kroku.
        transport.schedule((time) => {
            if (loopRef.current) return;
            draw.schedule(() => {
                transport.stop();
                setIsPlaying(false);
                setCurrentStep(lastStep);
            }, time);
        }, `${timeline.totalTicks}i`);
    }, [steps, timeline, lastStep, before]);

    // Pętla A–B na osi czasu.
    useEffect(() => {
        const transport = getTransport();
        if (loop) {
            transport.loopStart = `${timeline.starts[loop.start] ?? 0}i`;
            transport.loopEnd = `${timeline.starts[loop.end + 1] ?? timeline.totalTicks}i`;
            transport.loop = true;
        } else {
            transport.loop = false;
        }
        loopPasses.current = 0;
    }, [loop, timeline]);

    // Metronom: klik na każdą ćwierćnutę, akcent na pierwszą miarę taktu.
    useEffect(() => {
        const transport = getTransport();
        if (metronomeId.current !== null) {
            transport.clear(metronomeId.current);
            metronomeId.current = null;
        }
        if (metronome && volumeRef.current) {
            const volume = volumeRef.current;
            metronomeId.current = transport.scheduleRepeat(
                (time) => {
                    const ticks = transport.getTicksAtTime(time);
                    const beat = Math.round(ticks / PPQ) % BEATS_PER_BAR;
                    playClick(time, beat === 0, volume);
                },
                '4n',
                0,
            );
        }
    }, [metronome, steps]);

    const stop = useCallback(() => {
        countInTimers.current.forEach((t) => window.clearTimeout(t));
        countInTimers.current = [];
        setCountInBeat(null);
        getTransport().pause();
        setIsPlaying(false);
    }, []);

    // fromIndex: opcjonalnie krok, od którego zacząć (np. odsłuch od zaznaczonego miejsca w edytorze).
    const play = useCallback(
        async (fromIndex?: number) => {
            if (steps.length === 0) return;
            await startAudio();
            try {
                await readyRef.current;
            } catch {
                return;
            }
            const transport = getTransport();
            let from =
                typeof fromIndex === 'number'
                    ? Math.min(lastStep, Math.max(0, fromIndex))
                    : currentStep >= lastStep && !loop
                    ? 0
                    : currentStep;
            if (loop && (from < loop.start || from > loop.end)) from = loop.start;
            loopPasses.current = 0;
            setCurrentStep(from);
            const offset = `${timeline.starts[from] ?? 0}i`;
            setIsPlaying(true);

            if (countIn && volumeRef.current) {
                const beat = 60 / bpmRef.current;
                const t0 = now() + 0.05;
                for (let i = 0; i < BEATS_PER_BAR; i++) {
                    playClick(t0 + i * beat, i === 0, volumeRef.current);
                    countInTimers.current.push(
                        window.setTimeout(() => setCountInBeat(i + 1), (0.05 + i * beat) * 1000),
                    );
                }
                countInTimers.current.push(
                    window.setTimeout(() => setCountInBeat(null), (0.05 + BEATS_PER_BAR * beat) * 1000),
                );
                transport.start(t0 + BEATS_PER_BAR * beat, offset);
            } else {
                transport.start(undefined, offset);
            }
        },
        [steps, currentStep, lastStep, loop, timeline, countIn],
    );

    const togglePlay = useCallback(() => (isPlaying ? stop() : play()), [isPlaying, play, stop]);

    // Ręczne przejście do kroku: zatrzymuje odtwarzanie i odgrywa dźwięki tego kroku.
    const seek = useCallback(
        async (index: number) => {
            const target = Math.min(lastStep, Math.max(0, index));
            stop();
            getTransport().ticks = timeline.starts[target] ?? 0;
            setCurrentStep(target);
            const step = steps[target];
            if (step && isReady) {
                await startAudio();
                const seconds = (stepDurationQuarters(step) * 60) / bpmRef.current;
                playableNotes(step).forEach((n) =>
                    playNote(
                        n.guitarString,
                        n.guitarFret,
                        Math.max(seconds, ((n.sustain ?? 0) * 60) / bpmRef.current),
                        undefined,
                        {
                            technique: n.technique,
                            bend: n.bend,
                            bendPoints: n.bendPoints,
                            vibrato: n.vibrato,
                            fromFret: before[target]?.[n.guitarString],
                        },
                    ),
                );
            }
        },
        [lastStep, stop, timeline, steps, isReady, before],
    );

    const setBpm = useCallback((value: number) => setBpmState(clampBpm(value)), []);

    const setLoopStart = useCallback(() => {
        setLoop((l) => ({ start: currentStep, end: l && l.end >= currentStep ? l.end : lastStep }));
    }, [currentStep, lastStep]);

    const setLoopEnd = useCallback(() => {
        setLoop((l) => ({ start: l && l.start <= currentStep ? l.start : 0, end: currentStep }));
    }, [currentStep]);

    return {
        steps,
        timeline,
        currentStep,
        isPlaying,
        isReady,
        countInBeat,
        bpm,
        defaultBpm,
        isMuted,
        metronome,
        countIn,
        loop,
        trainer,
        play,
        stop,
        togglePlay,
        seek,
        next: () => seek(currentStep + 1),
        prev: () => seek(currentStep - 1),
        restart: () => seek(loop ? loop.start : 0),
        setBpm,
        setIsMuted,
        setMetronome,
        setCountIn,
        setLoop,
        setLoopStart,
        setLoopEnd,
        setTrainer,
    };
}

export type Player = ReturnType<typeof usePlayer>;
