import { CSSProperties, useContext, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
    faArrowLeft,
    faBackwardStep,
    faCompress,
    faDownload,
    faExpand,
    faForwardStep,
    faMobileScreenButton,
    faPause,
    faPlay,
    faRotateLeft,
    faSliders,
    faVolumeHigh,
    faVolumeXmark,
} from '@fortawesome/free-solid-svg-icons';
import { Song, SongTone, ToneType } from 'types';
import { SongsService } from 'services/SongsService';
import { Context } from 'views/PlayView/PlayView';
import API_URL from 'config';
import GuitarNeck from 'components/GuitarNeck/GuitarNeck';
import TabStrip from 'components/TabStrip/TabStrip';
import { usePlayer, BPM_MAX, BPM_MIN } from 'player/usePlayer';
import { usePlayerPrefs, loadProgress, saveProgress } from 'player/preferences';
import { describeStep, noteName, playableNotes } from 'player/music';
import { useMediaQuery } from 'hooks/useMediaQuery';
import styles from './GuitarView.module.scss';

const isTyping = (target: EventTarget | null) =>
    target instanceof HTMLElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);

const GuitarView = () => {
    const location = useLocation();
    const [searchParams] = useSearchParams();
    const { thinStringOnTop, setThinStringOnTop } = useContext(Context);
    const [song, setSong] = useState<Song | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [toolsOpen, setToolsOpen] = useState(false);
    const [prefs, setPrefs] = usePlayerPrefs();
    const isPhonePortrait = useMediaQuery('(max-width: 767px) and (orientation: portrait)');
    // Telefon obrócony na bok: cały gryf na ekranie, bez górnego paska aplikacji.
    const isPhoneLandscape = useMediaQuery('(orientation: landscape) and (max-height: 500px)');
    const [isFullscreen, setIsFullscreen] = useState(false);

    useEffect(() => {
        document.body.classList.toggle('guitar-immersive', isPhoneLandscape);
        return () => document.body.classList.remove('guitar-immersive');
    }, [isPhoneLandscape]);

    useEffect(() => {
        const onChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
        document.addEventListener('fullscreenchange', onChange);
        return () => document.removeEventListener('fullscreenchange', onChange);
    }, []);

    const toggleFullscreen = () => {
        if (document.fullscreenElement) {
            document.exitFullscreen().catch(() => undefined);
        } else {
            document.documentElement.requestFullscreen?.().catch(() => undefined);
        }
    };

    const effectiveTone = useMemo<SongTone>(
        () =>
            prefs.toneOverride === 'song'
                ? song?.tone ?? { type: 'clean', gain: 50 }
                : { type: prefs.toneOverride, gain: song?.tone?.gain ?? 60 },
        [prefs.toneOverride, song?.tone?.type, song?.tone?.gain],
    );
    const player = usePlayer(song?.tablature ?? null, song?.bpm ?? 120, effectiveTone);
    const { steps, currentStep } = player;

    // Pełny utwór pobieramy po id z adresu.
    useEffect(() => {
        const songId = location.pathname.split('/').pop();
        let isCurrent = true;
        setIsLoading(true);
        if (!songId) return;
        new SongsService().getSongById(songId).then((found) => {
            if (!isCurrent) return;
            setSong(found);
            setIsLoading(false);
        });
        return () => {
            isCurrent = false;
        };
    }, [location.pathname]);

    // „Graj dalej” z pulpitu: wracamy do zapamiętanego kroku i tempa.
    useEffect(() => {
        if (!song || searchParams.get('wznow') !== '1') return;
        const saved = loadProgress(song.idSong);
        if (saved) {
            player.setBpm(saved.bpm);
            player.seek(saved.step);
        }
    }, [song]);

    // Ustawienia metronomu i odliczania pamiętane między utworami.
    useEffect(() => {
        player.setMetronome(prefs.metronome);
        player.setCountIn(prefs.countIn);
    }, [prefs.metronome, prefs.countIn]);

    // Zapamiętujemy, gdzie skończyłeś.
    useEffect(() => {
        if (!song || steps.length === 0) return;
        const t = window.setTimeout(
            () =>
                saveProgress({
                    idSong: song.idSong,
                    title: song.songTitle,
                    author: song.author,
                    step: currentStep,
                    steps: steps.length,
                    bpm: player.bpm,
                    at: Date.now(),
                }),
            800,
        );
        return () => window.clearTimeout(t);
    }, [song, currentStep, player.bpm, steps.length]);

    // Skróty klawiszowe (działają też z pedałami Bluetooth, które udają klawiaturę).
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (isTyping(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
            const keys: Record<string, () => void> = {
                ' ': player.togglePlay,
                ArrowRight: player.next,
                ArrowLeft: player.prev,
                ArrowUp: () => player.setBpm(player.bpm + 5),
                ArrowDown: () => player.setBpm(player.bpm - 5),
                Home: player.restart,
                m: () => setPrefs({ metronome: !prefs.metronome }),
                t: () => setPrefs({ showTab: !prefs.showTab }),
                n: () => setPrefs({ showHighway: !prefs.showHighway }),
                a: player.setLoopStart,
                b: player.setLoopEnd,
                Escape: () => player.setLoop(null),
            };
            const action = keys[e.key];
            if (action) {
                e.preventDefault();
                action();
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [player, prefs, setPrefs]);

    if (isLoading) {
        return <div className={styles.empty}>Wczytuję utwór…</div>;
    }
    if (!song) {
        return (
            <div className={styles.empty}>
                <h1>Nie ma takiego utworu</h1>
                <p>Mógł zostać usunięty albo link jest niepełny.</p>
                <Link to="/play/dashboard">Wróć do pulpitu</Link>
            </div>
        );
    }

    const current = steps[currentStep];
    const next = steps[currentStep + 1];
    const currentNotes = playableNotes(current);
    const nextNotes = playableNotes(next);
    const progress = steps.length > 1 ? (currentStep / (steps.length - 1)) * 100 : 0;

    const chipNote = (notes: ReturnType<typeof playableNotes>) =>
        notes.length === 0 ? '–' : notes.map((n) => noteName(n.guitarString, n.guitarFret)).join(' ');

    const tools = (
        <div className={styles.tools}>
            <div className={styles.toolGroup} role="group" aria-label="Metronom i odliczanie">
                <button
                    type="button"
                    className={styles.toggle}
                    aria-pressed={prefs.metronome}
                    onClick={() => setPrefs({ metronome: !prefs.metronome })}
                >
                    Metronom
                </button>
                <button
                    type="button"
                    className={styles.toggle}
                    aria-pressed={prefs.countIn}
                    onClick={() => setPrefs({ countIn: !prefs.countIn })}
                >
                    Odliczanie
                </button>
            </div>
            <div className={styles.toolGroup} role="group" aria-label="Pętla">
                <span className={styles.toolLabel}>Pętla</span>
                <button
                    type="button"
                    className={styles.toggle}
                    onClick={player.setLoopStart}
                    title="Początek pętli na bieżącym kroku (klawisz A)"
                >
                    A{player.loop ? ` ${player.loop.start + 1}` : ''}
                </button>
                <button
                    type="button"
                    className={styles.toggle}
                    onClick={player.setLoopEnd}
                    title="Koniec pętli na bieżącym kroku (klawisz B)"
                >
                    B{player.loop ? ` ${player.loop.end + 1}` : ''}
                </button>
                {player.loop && (
                    <button type="button" className={styles.link} onClick={() => player.setLoop(null)}>
                        Wyłącz
                    </button>
                )}
            </div>
            <div className={styles.toolGroup} role="group" aria-label="Trener tempa">
                <button
                    type="button"
                    className={styles.toggle}
                    aria-pressed={player.trainer.enabled}
                    disabled={!player.loop}
                    title={player.loop ? '' : 'Najpierw ustaw pętlę A–B'}
                    onClick={() => player.setTrainer({ ...player.trainer, enabled: !player.trainer.enabled })}
                >
                    Trener tempa
                </button>
                {player.trainer.enabled && (
                    <span className={styles.toolLabel}>
                        +
                        <input
                            className={styles.smallInput}
                            type="number"
                            min={1}
                            max={20}
                            value={player.trainer.increment}
                            aria-label="O ile BPM przyspieszać po każdej pętli"
                            onChange={(e) =>
                                player.setTrainer({ ...player.trainer, increment: Number(e.target.value) || 1 })
                            }
                        />
                        BPM do
                        <input
                            className={styles.smallInput}
                            type="number"
                            min={BPM_MIN}
                            max={BPM_MAX}
                            value={player.trainer.target}
                            aria-label="Docelowe tempo"
                            onChange={(e) =>
                                player.setTrainer({ ...player.trainer, target: Number(e.target.value) || player.bpm })
                            }
                        />
                    </span>
                )}
            </div>
            <div className={styles.toolGroup} role="group" aria-label="Widok">
                <button
                    type="button"
                    className={styles.toggle}
                    aria-pressed={prefs.showHighway}
                    onClick={() => setPrefs({ showHighway: !prefs.showHighway })}
                >
                    Nadchodzące nuty
                </button>
                <button
                    type="button"
                    className={styles.toggle}
                    onClick={() => setThinStringOnTop(!thinStringOnTop)}
                    title="Zmień układ strun na gryfie i w tabulaturze"
                >
                    {thinStringOnTop ? 'Cienka struna na górze' : 'Gruba struna na górze'}
                </button>
                <button
                    type="button"
                    className={styles.toggle}
                    aria-pressed={prefs.showTab}
                    onClick={() => setPrefs({ showTab: !prefs.showTab })}
                >
                    Tabulatura
                </button>
                <label className={styles.toolLabel}>
                    Brzmienie
                    <select
                        className={styles.select}
                        value={prefs.toneOverride}
                        onChange={(e) => setPrefs({ toneOverride: e.target.value as 'song' | ToneType })}
                    >
                        <option value="song">Jak w utworze</option>
                        <option value="clean">Czyste</option>
                        <option value="crunch">Crunch</option>
                        <option value="distortion">Przester</option>
                    </select>
                </label>
                <label className={styles.toolLabel}>
                    Na nutach
                    <select
                        className={styles.select}
                        value={prefs.labelMode}
                        onChange={(e) => setPrefs({ labelMode: e.target.value as typeof prefs.labelMode })}
                    >
                        <option value="note">nazwa dźwięku</option>
                        <option value="fret">numer progu</option>
                        <option value="none">nic</option>
                    </select>
                </label>
            </div>
        </div>
    );

    return (
        <div
            className={`${styles.view} ${isPhonePortrait ? styles.phone : ''} ${
                isPhoneLandscape ? styles.landscape : ''
            }`}
        >
            <header className={styles.head}>
                <div className={styles.titleBlock}>
                    <Link to="/play/dashboard" className={styles.back}>
                        <FontAwesomeIcon icon={faArrowLeft} /> Pulpit
                    </Link>
                    <h1 className={styles.title}>{song.songTitle}</h1>
                    <p className={styles.meta}>
                        <span>{song.author}</span>
                        <span>Tempo domyślne {song.bpm} BPM</span>
                        <a href={`${API_URL}/api/songs/${song.idSong}/tablature`} className={styles.download}>
                            <FontAwesomeIcon icon={faDownload} /> Pobierz tabulaturę
                        </a>
                    </p>
                </div>
                <div className={styles.chips} aria-live="polite">
                    <div className={styles.chipNow}>
                        <span className={styles.chipNote}>{chipNote(currentNotes)}</span>
                        <span className={styles.chipText}>teraz: {describeStep(current)}</span>
                    </div>
                    <div className={styles.chip}>
                        <span className={styles.chipNote}>{chipNote(nextNotes)}</span>
                        <span className={styles.chipText}>
                            {next ? `potem: ${describeStep(next)}` : 'koniec utworu'}
                        </span>
                    </div>
                </div>
            </header>

            {isPhonePortrait && (
                <p className={styles.rotateHint}>
                    <FontAwesomeIcon icon={faMobileScreenButton} className={styles.rotateIcon} />
                    Obróć telefon poziomo, żeby zobaczyć cały gryf.
                </p>
            )}

            <section className={styles.stage} aria-label="Gryf">
                <GuitarNeck
                    current={current}
                    next={next}
                    orientation="horizontal"
                    fit={isPhoneLandscape}
                    labelMode={prefs.labelMode}
                    thinStringOnTop={thinStringOnTop}
                    highway={
                        prefs.showHighway
                            ? {
                                  steps,
                                  starts: player.timeline.starts,
                                  currentStep,
                                  isPlaying: player.isPlaying,
                                  loopEnd: player.loop ? player.loop.end : null,
                                  bpm: player.bpm,
                              }
                            : undefined
                    }
                />
                {player.countInBeat !== null && (
                    <div className={styles.countIn} aria-live="assertive">
                        {player.countInBeat}
                    </div>
                )}
            </section>

            {prefs.showTab && (
                <section aria-label="Tabulatura" className={styles.tab}>
                    <TabStrip
                        steps={steps}
                        current={currentStep}
                        loop={player.loop}
                        onSeek={player.seek}
                        onSelectLoop={player.setLoop}
                        thinStringOnTop={thinStringOnTop}
                    />
                </section>
            )}

            <section className={styles.controls} aria-label="Sterowanie utworem">
                <div className={styles.transport}>
                    <button
                        type="button"
                        className={styles.iconButton}
                        aria-label="Od początku (Home)"
                        onClick={player.restart}
                    >
                        <FontAwesomeIcon icon={faRotateLeft} />
                    </button>
                    <button
                        type="button"
                        className={styles.iconButton}
                        aria-label="Poprzedni krok (strzałka w lewo)"
                        onClick={player.prev}
                    >
                        <FontAwesomeIcon icon={faBackwardStep} />
                    </button>
                    <button
                        type="button"
                        className={styles.playButton}
                        aria-label={player.isPlaying ? 'Pauza (spacja)' : 'Odtwórz (spacja)'}
                        onClick={player.togglePlay}
                        disabled={!player.isReady}
                    >
                        <FontAwesomeIcon icon={player.isPlaying ? faPause : faPlay} />
                    </button>
                    <button
                        type="button"
                        className={styles.iconButton}
                        aria-label="Następny krok (strzałka w prawo)"
                        onClick={player.next}
                    >
                        <FontAwesomeIcon icon={faForwardStep} />
                    </button>
                    <button
                        type="button"
                        className={styles.iconButton}
                        aria-label={player.isMuted ? 'Włącz dźwięk' : 'Wycisz'}
                        onClick={() => player.setIsMuted(!player.isMuted)}
                    >
                        <FontAwesomeIcon icon={player.isMuted ? faVolumeXmark : faVolumeHigh} />
                    </button>
                </div>

                <div className={styles.progress}>
                    <input
                        type="range"
                        min={0}
                        max={Math.max(0, steps.length - 1)}
                        value={currentStep}
                        onChange={(e) => player.seek(Number(e.target.value))}
                        aria-label="Krok utworu"
                        style={{ '--progress': `${progress}%` } as CSSProperties}
                    />
                    <div className={styles.progressText}>
                        <span>
                            Krok {currentStep + 1} z {steps.length}
                        </span>
                        {player.loop && (
                            <span>
                                Pętla {player.loop.start + 1}–{player.loop.end + 1}
                            </span>
                        )}
                    </div>
                </div>

                <div className={styles.tempo} role="group" aria-label="Tempo">
                    <button
                        type="button"
                        className={styles.tempoButton}
                        aria-label="Wolniej o 5 BPM (strzałka w dół)"
                        onClick={() => player.setBpm(player.bpm - 5)}
                    >
                        −
                    </button>
                    <span className={styles.bpm}>
                        {player.bpm} <small>BPM</small>
                    </span>
                    <button
                        type="button"
                        className={styles.tempoButton}
                        aria-label="Szybciej o 5 BPM (strzałka w górę)"
                        onClick={() => player.setBpm(player.bpm + 5)}
                    >
                        +
                    </button>
                    {player.bpm !== song.bpm && (
                        <button type="button" className={styles.link} onClick={() => player.setBpm(song.bpm)}>
                            Domyślne
                        </button>
                    )}
                </div>

                <button
                    type="button"
                    className={styles.toolsToggle}
                    aria-expanded={toolsOpen}
                    onClick={() => setToolsOpen(!toolsOpen)}
                >
                    <FontAwesomeIcon icon={faSliders} /> Narzędzia
                </button>
                {isPhoneLandscape && document.fullscreenEnabled && (
                    <button
                        type="button"
                        className={styles.iconButton}
                        aria-label={isFullscreen ? 'Zamknij pełny ekran' : 'Pełny ekran'}
                        onClick={toggleFullscreen}
                    >
                        <FontAwesomeIcon icon={isFullscreen ? faCompress : faExpand} />
                    </button>
                )}
                {toolsOpen && tools}
            </section>
            <p className={styles.shortcuts}>
                Skróty: spacja graj/pauza, strzałki krok i tempo, A/B pętla, Esc wyłącza pętlę, M metronom, T
                tabulatura, N nadchodzące nuty.
            </p>
        </div>
    );
};

export { GuitarView };
