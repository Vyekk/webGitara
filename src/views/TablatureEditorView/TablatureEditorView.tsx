import { useNavigate, useLocation } from 'react-router-dom';
import Button from 'components/Button/Button';
import Input from 'components/Input/Input';
import TablatureEditor from 'components/TablatureEditor/TablatureEditor';
import styles from 'views/TablatureEditorView/TablatureEditorView.module.scss';
import { ReactNode, useContext, useEffect, useState } from 'react';
import { Song, TablatureActiveLineColumn, InfoMessage, Tablature } from 'types';
import { Link } from 'react-router-dom';
import GuitarChords from 'utils/guitarChords';
import { ChordPosition } from 'types';
import {
    clearNoteExtras,
    convertFormDataToTablature,
    convertFormDataWithPositions,
    TabPosition,
} from 'utils/tablatureConverters';
import { usePlayer } from 'player/usePlayer';
import { Context } from 'views/PlayView/PlayView';
import { formatCell, parseCell } from 'player/music';
import { parseRocksmithXml, RocksmithImportError } from 'utils/rocksmithImport';
import { SongTone, Technique, ToneType } from 'types';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faPlay, faStop } from '@fortawesome/free-solid-svg-icons';
import { ModalContext } from 'components/Modal/ModalContext';
import { convertTablatureToFormData } from 'utils/tablatureConverters';
import { useSongs } from 'context/SongsContext';
import useRequiredUser from 'utils/useRequiredUser';
import { SongsService } from 'services/SongsService';

const CHORD_NAMES = [
    'A',
    'A#',
    'B',
    'C',
    'C#',
    'D',
    'D#',
    'E',
    'F',
    'F#',
    'G',
    'Am',
    'Am#',
    'Bm',
    'Cm',
    'Cm#',
    'Dm',
    'Dm#',
    'Em',
    'Fm',
    'Fm#',
    'Gm',
    'Gm#',
];

// Przyciski technik: kod, podpis na przycisku i podpowiedź.
const TECHNIQUE_BUTTONS: { technique: Technique; bend?: number; label: string; hint: string }[] = [
    { technique: 'hammer', label: 'h', hint: 'Hammer-on z poprzedniej nuty na tej strunie (wpisz h7)' },
    { technique: 'pull', label: 'p', hint: 'Pull-off z poprzedniej nuty na tej strunie (wpisz p5)' },
    { technique: 'slideUp', label: '/', hint: 'Slide w górę z poprzedniej nuty (wpisz /7)' },
    { technique: 'slideDown', label: '\\', hint: 'Slide w dół z poprzedniej nuty (wpisz \\5)' },
    { technique: 'bend', bend: 1, label: '↑½', hint: 'Podciągnij o pół tonu (wpisz 7b1)' },
    { technique: 'bend', bend: 2, label: '↑1', hint: 'Podciągnij o cały ton (wpisz 7b)' },
    { technique: 'bend', bend: 3, label: '↑1½', hint: 'Podciągnij o półtora tonu (wpisz 7b3)' },
    { technique: 'release', bend: 2, label: '↓', hint: 'Puść podciągnięcie o cały ton (wpisz 7r)' },
    { technique: 'vibrato', label: '~', hint: 'Vibrato (wpisz 7~)' },
    { technique: 'mute', label: 'PM', hint: 'Palm mute, przytłumienie dłonią (wpisz 7m)' },
    { technique: 'dead', label: 'x', hint: 'Stłumiona struna bez wysokości (wpisz x)' },
    { technique: 'tap', label: 'T', hint: 'Tapping prawą ręką (wpisz t7)' },
    { technique: 'pinch', label: 'PH', hint: 'Flażolet sztuczny, pinch harmonic (wpisz 7*)' },
    { technique: 'harmonic', label: '◇', hint: 'Flażolet naturalny, np. na 12. progu (wpisz 12<)' },
];

const TablatureEditorView = () => {
    const [song, setSong] = useState<Song | null>(null);
    const [numberOfTablatureLines, setNumberOfTablatureLines] = useState(1);
    const [newSongTitle, setNewSongTitle] = useState('');
    const [newSongBpm, setNewSongBpm] = useState(120);
    // Brzmienie gitary w utworze (czyste / crunch / przester) i siła przesteru.
    const [tone, setToneState] = useState<SongTone>({ type: 'clean', gain: 50 });
    const [selectedChord, setSelectedChord] = useState<string>('A');
    const [insertChordPositions, setInsertChordPositions] = useState<ChordPosition[]>([]);
    const [activeColumn, setActiveColumn] = useState<TablatureActiveLineColumn | null>(null);
    const [duration, setDuration] = useState('♩');
    const [insertColumnDuration, setInsertColumnDuration] = useState<{ value: string }>({
        value: '♩',
    });
    const [errorMessage, setErrorMessage] = useState<InfoMessage>({ message: null });
    const [infoMessage, setInfoMessage] = useState<InfoMessage>({ message: null });
    const [fullFormData, setFullFormData] = useState<Record<string, string>>({});
    const [fullFormDataDuration, setFullFormDataDuration] = useState<Record<string, string>>({});
    const [selectedVersion, setSelectedVersion] = useState('');
    const [versionList, setVersionList] = useState<{ version_number: number; edited_at: string }[]>([]);
    const navigate = useNavigate();
    const { openModal, setModal } = useContext(ModalContext);
    const [formData, setFormData] = useState<Record<string, string>>({});
    const [formDataDuration, setFormDataDuration] = useState<Record<string, string>>({});
    const { thinStringOnTop } = useContext(Context);
    // Utwór zaimportowany z Rocksmitha zapisuje się jako prywatny (tylko na koncie użytkownika).
    const [importedPrivate, setImportedPrivate] = useState(false);
    const isPrivateSong = importedPrivate || Boolean(song?.isPrivate);

    const handleRocksmithImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        try {
            const result = parseRocksmithXml(await file.text());
            const { formData: converted, formDataDuration: convertedDuration } = convertTablatureToFormData(
                result.tablature,
            );
            setFormData(converted);
            setFormDataDuration(convertedDuration);
            setFullFormData(converted);
            setFullFormDataDuration(convertedDuration);
            setNumberOfTablatureLines(Math.max(1, Math.ceil(result.tablature.length / 50)));
            if (!newSongTitle.trim()) setNewSongTitle(result.title.slice(0, 40));
            setNewSongBpm(result.bpm);
            setToneState(result.tone);
            setImportedPrivate(true);
            setInfoMessage({
                message: [
                    `Zaimportowano „${result.title}” (${result.artist}, partia ${result.arrangement}): ` +
                        `${result.notesCount} dźwięków, tempo ${result.bpm} BPM.`,
                    'Utwór zapisze się jako prywatny: zobaczysz go tylko Ty, nie trafi do wspólnej biblioteki.',
                    ...result.warnings,
                ].join('\n\n'),
            });
        } catch (err) {
            setErrorMessage({
                message:
                    err instanceof RocksmithImportError
                        ? err.message
                        : 'Nie udało się odczytać pliku. Wybierz plik XML partii (np. ..._lead.xml).',
            });
        }
    };

    // Odsłuch: gramy migawkę tabulatury z chwili kliknięcia, żeby edycja w trakcie nie przerywała grania.
    const [preview, setPreview] = useState<{ tablature: Tablature; positions: TabPosition[] } | null>(null);
    // Krok, od którego zacząć odsłuch (null = nic nie czeka na start).
    const [pendingPlay, setPendingPlay] = useState<number | null>(null);
    const player = usePlayer(preview?.tablature ?? null, newSongBpm, tone);
    const playingPosition = player.isPlaying && preview ? preview.positions[player.currentStep] : undefined;

    useEffect(() => {
        player.setCountIn(false);
    }, []);

    useEffect(() => {
        if (pendingPlay === null || !preview || player.steps !== preview.tablature) return;
        const from = pendingPlay;
        setPendingPlay(null);
        player.play(from);
    }, [pendingPlay, preview, player.steps, player.play]);

    // Nakłada technikę na klikniętą nutę (drugie kliknięcie tej samej techniki ją zdejmuje).
    const handleTechnique = (technique: Technique, bend?: number) => {
        const line = activeColumn?.tablatureLineNumber;
        const column = activeColumn?.tablatureColumnNumber;
        const string = activeColumn?.tablatureString;
        if (!line || !column || !string) {
            setErrorMessage({ message: 'Kliknij najpierw dźwięk w tabulaturze, a potem wybierz technikę.' });
            return;
        }
        const key = `string-${string}-column-${column}-line-${line}`;
        const current = parseCell(formData[key]);
        if (!current && technique !== 'dead') {
            setErrorMessage({ message: 'W tej komórce nie ma dźwięku. Wpisz najpierw numer progu.' });
            return;
        }
        const same = current?.technique === technique && (current?.bend ?? undefined) === bend;
        const value = formatCell({
            guitarFret: current?.fret ?? 0,
            technique: same ? undefined : technique,
            bend: same ? undefined : bend,
        });
        setFormData((prev) => ({ ...prev, [key]: value }));
        const durationKey = `duration-${line}-${column}`;
        if (!formDataDuration[durationKey]) {
            setFormDataDuration((prev) => ({ ...prev, [durationKey]: '♩' }));
        }
    };

    const handlePreview = () => {
        if (player.isPlaying) {
            player.stop();
            return;
        }
        const converted = convertFormDataWithPositions(fullFormData, fullFormDataDuration);
        if (!converted.tablature.some((step) => step.some((n) => !n.rest))) {
            setErrorMessage({ message: 'Wpisz najpierw kilka dźwięków w tabulaturze, żeby było co odsłuchać.' });
            return;
        }
        setPreview(converted);
        // Od zaznaczonej kolumny (pierwszy krok w niej albo za nią), a bez zaznaczenia od początku.
        const line = activeColumn?.tablatureLineNumber;
        const column = Number(activeColumn?.tablatureColumnNumber);
        const start =
            line && column
                ? converted.positions.findIndex((p) => p.line > line || (p.line === line && p.column >= column))
                : 0;
        setPendingPlay(Math.max(0, start));
    };
    const location = useLocation();
    const { songs, addSong, updateSong, getSongHistoryVersions, getSongHistoryVersion } = useSongs();
    const user = useRequiredUser();

    useEffect(() => {
        if (!song) return;
        const { formData: convertedFormData, formDataDuration: convertedFormDataDuration } = convertTablatureToFormData(
            song.tablature,
        );
        const numberOfLines = Math.ceil(song.tablature.length / 50);
        setNumberOfTablatureLines(numberOfLines);
        setFormData(convertedFormData);
        setFormDataDuration(convertedFormDataDuration);
    }, [song]);

    useEffect(() => {
        if (errorMessage.message) {
            handleOpenModal(<div className={styles.errorMessage}>{errorMessage.message}</div>);
        }
    }, [errorMessage]);

    useEffect(() => {
        if (infoMessage.message) {
            handleOpenModal(<div className={styles.infoMessage}>{infoMessage.message}</div>);
        }
    }, [infoMessage]);

    const handleOpenModal = (content: ReactNode) => {
        const modalContent = content;
        setModal(modalContent);
        openModal();
    };

    // Pełny utwór (z tabulaturą) pobieramy po id z adresu. Zależność od `songs` sprawia,
    // że po zapisie (odświeżenie listy) edytor wczytuje zapisaną wersję.
    // Zmiana strony (inny utwór albo nowy) zatrzymuje odsłuch.
    useEffect(() => {
        player.stop();
    }, [location.pathname]);

    useEffect(() => {
        songReset();
        const songId = location.pathname.match(/\/edit\/([^/]+)$/)?.[1];
        if (!songId) return;
        let isCurrent = true;
        new SongsService().getSongById(songId).then((foundSong) => {
            if (!isCurrent) return;
            if (!foundSong) {
                navigate(`/play/edit`);
                return;
            }
            if (
                foundSong.idUser !== user.idUser &&
                !(Array.isArray(user.roles) && (user.roles.includes('admin') || user.roles.includes('moderator')))
            ) {
                setErrorMessage({ message: 'Nie masz uprawnień do edycji tego utworu' });
                navigate('/play/edit');
                return;
            }

            setSong(foundSong);
            setNewSongBpm(foundSong.bpm);
            setToneState(foundSong.tone ?? { type: 'clean', gain: 50 });
            setNewSongTitle(foundSong.songTitle);
        });
        return () => {
            isCurrent = false;
        };
    }, [songs, location.pathname]);

    useEffect(() => {
        const fetchVersions = async () => {
            if (!song || !song.idSong) return;
            try {
                const versions = await getSongHistoryVersions(song.idSong);
                setVersionList(versions);
            } catch (error) {
                setVersionList([]);
            }
        };
        fetchVersions();
    }, [song, getSongHistoryVersions]);

    useEffect(() => {
        setSelectedVersion(''); // resetuj wersję po zmianie piosenki
    }, [song]);

    const songReset = () => {
        setSong(null);
        setNewSongTitle('');
        setNewSongBpm(120);
        setToneState({ type: 'clean', gain: 50 });
        clearNoteExtras();
        setFormData({});
        setFullFormData({});
        setFormDataDuration({});
        setFullFormDataDuration({});
    };

    const handleAddLine = () => {
        setNumberOfTablatureLines((prev) => prev + 1);
    };

    const handleRemoveLine = () => {
        if (numberOfTablatureLines > 1) {
            setNumberOfTablatureLines((prev) => prev - 1);
            const lineToRemove = numberOfTablatureLines;
            setFullFormData((prev) => {
                const updatedFormData = { ...prev };
                Object.keys(updatedFormData).forEach((key) => {
                    if (key.includes(`line-${lineToRemove}`)) {
                        delete updatedFormData[key];
                    }
                });
                return updatedFormData;
            });
            setFormData((prev) => {
                const updatedFormData = { ...prev };
                Object.keys(updatedFormData).forEach((key) => {
                    if (key.includes(`line-${lineToRemove}`)) {
                        delete updatedFormData[key];
                    }
                });
                return updatedFormData;
            });
            setFormDataDuration((prev) => {
                const updatedFormDataDuration = { ...prev };
                Object.keys(updatedFormDataDuration).forEach((key) => {
                    if (key.startsWith(`duration-${lineToRemove}-`)) {
                        delete updatedFormDataDuration[key];
                    }
                });
                return updatedFormDataDuration;
            });
        }
    };

    const handleInsertChord = () => {
        const selectedChordData = GuitarChords.find((chord) => chord.name === selectedChord);
        const positions = selectedChordData?.positions || [];
        setInsertChordPositions([...positions]);
    };

    const handleClearTabColumn = () => {
        setInsertChordPositions([]);
        setInsertColumnDuration({ value: '' });
    };

    const handleBpmChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const value = e.target.value;
        const bpmValue = parseInt(value, 10);
        if (!isNaN(bpmValue) && bpmValue >= 30 && bpmValue <= 300) {
            setNewSongBpm(bpmValue);
        }
    };

    const handleInsertBarline = () => {
        const barline = GuitarChords.find((chord) => chord.name === 'barline');
        const positions = barline?.positions || [];
        setInsertChordPositions([...positions]);
    };

    const handleSetDuration = () => {
        setInsertColumnDuration({ value: duration });
    };

    const handleSaveSong = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setErrorMessage({ message: null });
        if (!newSongTitle.trim()) {
            setTimeout(() => {
                setErrorMessage({ message: 'Proszę podać nazwę utworu' });
            }, 0);
            return;
        }

        const tablature = convertFormDataToTablature(fullFormData, fullFormDataDuration);
        const hasNotes = tablature.some((step) => step.length > 0);
        if (!hasNotes || tablature.length < 5) {
            setTimeout(() => {
                setErrorMessage({ message: 'Tablatura nie może być pusta lub zawierać mniej niż 5 dźwięków' });
            }, 0);
            return;
        }

        let newSongBackend;
        if (song) {
            newSongBackend = {
                idSong: song.idSong,
                idUser: user.idUser,
                title: newSongTitle,
                default_bpm: newSongBpm,
                tone,
                tablature,
            };
        } else if (importedPrivate) {
            newSongBackend = {
                idUser: user.idUser,
                title: newSongTitle,
                default_bpm: newSongBpm,
                tone,
                tablature,
                isPrivate: true,
            };
        } else {
            newSongBackend = {
                idUser: user.idUser,
                title: newSongTitle,
                default_bpm: newSongBpm,
                tone,
                tablature,
            };
        }

        // Odsłuch zatrzymujemy przy zapisie (edytor wczyta zapisaną wersję).
        player.stop();
        try {
            if (song) {
                await updateSong(newSongBackend);
                setInfoMessage({ message: 'Zapisano zmiany w utworze.' });
            } else {
                const idSong = await addSong(newSongBackend);
                setInfoMessage({ message: 'Utwór zapisany. Możesz dalej go edytować.' });
                // Dalsza praca to edycja zapisanego utworu (kolejny zapis go zaktualizuje, nie utworzy nowego).
                navigate(`/play/edit/${idSong}`, { replace: true });
            }
        } catch (error) {
            setErrorMessage({
                message: error instanceof Error ? error.message : 'Coś poszło nie tak podczas zapisu utworu.',
            });
        }
    };

    const handleTablatureDataChange = (lineData: Record<string, string>) => {
        setFullFormData((prev) => ({
            ...prev,
            ...lineData,
        }));
    };

    const handleDurationDataChange = (lineDurationData: Record<string, string>) => {
        setFullFormDataDuration((prev) => ({
            ...prev,
            ...lineDurationData,
        }));
    };

    const handleVersionChange = async (e: React.ChangeEvent<HTMLSelectElement>) => {
        const version = e.target.value;
        setSelectedVersion(version);
    };

    useEffect(() => {
        const fetchVersion = async () => {
            if (selectedVersion && song) {
                try {
                    const history = await getSongHistoryVersion(song.idSong, selectedVersion);
                    const historyTablature = history.tablature;
                    const { formData: convertedFormData, formDataDuration: convertedFormDataDuration } =
                        convertTablatureToFormData(historyTablature);
                    setFormData(convertedFormData);
                    setFormDataDuration(convertedFormDataDuration);
                    setFullFormData(convertedFormData);
                    setFullFormDataDuration(convertedFormDataDuration);
                } catch (error) {
                    setErrorMessage({ message: 'Nie udało się pobrać wybranej wersji.' });
                }
            } else if (song) {
                // Przywróć aktualną wersję z song
                const { formData: convertedFormData, formDataDuration: convertedFormDataDuration } =
                    convertTablatureToFormData(song.tablature);
                setFormData(convertedFormData);
                setFormDataDuration(convertedFormDataDuration);
                setFullFormData(convertedFormData);
                setFullFormDataDuration(convertedFormDataDuration);
            }
        };
        fetchVersion();
    }, [selectedVersion, song, getSongHistoryVersion]);

    return (
        <div className={styles.wrapper}>
            <div className={styles.head}>
                <Link className={styles.back} to="/play/biblioteka">
                    Wróć do biblioteki
                </Link>
                <h1 className={styles.title}>{song ? `Edycja: ${song.songTitle}` : 'Nowy utwór'}</h1>
                {isPrivateSong && (
                    <p className={styles.privateNote}>
                        Prywatny utwór: widzisz go tylko Ty, nie trafi do wspólnej biblioteki.
                    </p>
                )}
            </div>
            <form onSubmit={handleSaveSong} className={styles.form}>
                <section className={styles.meta} aria-label="Dane utworu">
                    <div className={styles.inputWrapper}>
                        <label htmlFor="songName">Nazwa utworu</label>
                        <Input
                            name="songName"
                            id="songName"
                            maxLength={40}
                            value={newSongTitle}
                            onChange={(e) => setNewSongTitle(e.target.value)}
                        >
                            Wprowadź nazwę
                        </Input>
                    </div>
                    <div className={styles.inputWrapper}>
                        <label htmlFor="authorName">Autor</label>
                        <Input name="authorName" id="authorName" readOnly>
                            {song ? song.author : user?.username || 'Anonim'}
                        </Input>
                    </div>
                    <div className={styles.inputWrapper}>
                        <label htmlFor="bpm">Tempo (BPM)</label>
                        <Input
                            name="bpm"
                            id="bpm"
                            type="number"
                            min={30}
                            max={300}
                            value={newSongBpm}
                            onChange={handleBpmChange}
                        />
                    </div>
                    <div className={styles.inputWrapper}>
                        <label htmlFor="toneType">Brzmienie gitary</label>
                        <select
                            id="toneType"
                            value={tone.type}
                            onChange={(e) => setToneState((t) => ({ ...t, type: e.target.value as ToneType }))}
                        >
                            <option value="clean">Czyste</option>
                            <option value="crunch">Crunch (lekki przester)</option>
                            <option value="distortion">Przester (metal)</option>
                        </select>
                    </div>
                    {tone.type !== 'clean' && (
                        <div className={styles.inputWrapper}>
                            <label htmlFor="toneGain">Siła przesteru: {tone.gain}%</label>
                            <input
                                id="toneGain"
                                type="range"
                                min={0}
                                max={100}
                                step={5}
                                value={tone.gain}
                                className={styles.range}
                                onChange={(e) => setToneState((t) => ({ ...t, gain: Number(e.target.value) }))}
                            />
                        </div>
                    )}
                    <div className={styles.inputWrapper}>
                        <label htmlFor="version">Wersja</label>
                        <select id="version" value={selectedVersion} onChange={handleVersionChange} disabled={!song}>
                            <option value="">Aktualna</option>
                            {versionList.map((v) => (
                                <option key={v.version_number} value={v.version_number}>
                                    {`Wersja ${v.version_number} (${new Date(v.edited_at).toLocaleString()})`}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div className={styles.inputWrapper}>
                        <label htmlFor="importTablature">Import z pliku JSON</label>
                        <div>
                            <Input
                                type="file"
                                id="importTablature"
                                accept="application/json"
                                onChange={async (e) => {
                                    const file = e.target.files?.[0];
                                    if (!file) return;
                                    try {
                                        const text = await file.text();
                                        const importedTablature = JSON.parse(text);
                                        const {
                                            formData: convertedFormData,
                                            formDataDuration: convertedFormDataDuration,
                                        } = convertTablatureToFormData(importedTablature);
                                        setFormData(convertedFormData);
                                        setFormDataDuration(convertedFormDataDuration);
                                        setFullFormData(convertedFormData);
                                        setFullFormDataDuration(convertedFormDataDuration);
                                        setNumberOfTablatureLines(Math.ceil(importedTablature.length / 50));
                                        setInfoMessage({ message: 'Tablatura została zaimportowana.' });
                                    } catch (err) {
                                        setErrorMessage({
                                            message:
                                                'Błąd importu tabulatury. Upewnij się, że plik jest poprawnym JSON.',
                                        });
                                    }
                                }}
                            />
                        </div>
                    </div>
                    {!song && (
                        <div className={`${styles.inputWrapper} ${styles.rocksmith}`}>
                            <label htmlFor="importRocksmith">Import z Rocksmitha (plik XML partii)</label>
                            <Input
                                type="file"
                                id="importRocksmith"
                                accept=".xml,text/xml"
                                onChange={handleRocksmithImport}
                            />
                            <p className={styles.importHint}>
                                Rozpakuj plik .psarc w Rocksmith Custom Song Toolkit (zakładka Packer/Unpacker, zaznacz
                                „SNG to XML”, potem Unpack) i wybierz plik z folderu songs/arr, np. ..._lead.xml. Plik
                                zostaje na Twoim komputerze, a utwór zapisze się jako prywatny.
                            </p>
                        </div>
                    )}
                </section>

                <section className={styles.toolbar} aria-label="Narzędzia tabulatury">
                    <div className={styles.toolGroup}>
                        <span className={styles.toolLabel}>Akord</span>
                        <select
                            className={styles.select}
                            aria-label="Wybierz akord"
                            value={selectedChord}
                            onChange={(e) => setSelectedChord(e.target.value)}
                        >
                            {CHORD_NAMES.map((name) => (
                                <option key={name} value={name}>
                                    {name}
                                </option>
                            ))}
                        </select>
                        <button type="button" className={styles.tool} onClick={handleInsertChord}>
                            Wstaw
                        </button>
                    </div>
                    <div className={styles.toolGroup}>
                        <span className={styles.toolLabel}>Rytm</span>
                        <select
                            className={`${styles.select} ${styles.durationSelect}`}
                            aria-label="Wartość rytmiczna"
                            value={duration}
                            onChange={(e) => setDuration(e.target.value)}
                        >
                            <option value="𝅝">𝅝</option>
                            <option value="𝅗𝅥">𝅗𝅥</option>
                            <option value="♩">♩</option>
                            <option value="♪">♪</option>
                            <option value="𝅘𝅥𝅯">𝅘𝅥𝅯</option>
                            <option value="𝅘𝅥𝅰">𝅘𝅥𝅰</option>
                            <option value="𝅘𝅥𝅱">𝅘𝅥𝅱</option>
                            <option value="♩³">♩³</option>
                            <option value="♪³">♪³</option>
                            <option value="𝅘𝅥𝅯³">𝅘𝅥𝅯³</option>
                        </select>
                        <button type="button" className={styles.tool} onClick={handleSetDuration}>
                            Ustaw
                        </button>
                    </div>
                    <div className={styles.toolGroup}>
                        <button type="button" className={styles.tool} onClick={handleInsertBarline}>
                            Kreska taktowa
                        </button>
                        <button type="button" className={styles.tool} onClick={handleClearTabColumn}>
                            Wyczyść kolumnę
                        </button>
                    </div>
                    <div className={styles.toolGroup} role="group" aria-label="Techniki">
                        <span className={styles.toolLabel}>Technika</span>
                        {TECHNIQUE_BUTTONS.map((b) => (
                            <button
                                key={`${b.technique}-${b.bend ?? ''}`}
                                type="button"
                                className={styles.techButton}
                                title={b.hint}
                                aria-label={b.hint}
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => handleTechnique(b.technique, b.bend)}
                            >
                                {b.label}
                            </button>
                        ))}
                    </div>
                    <div className={`${styles.toolGroup} ${styles.listen}`}>
                        <button
                            type="button"
                            className={player.isPlaying ? styles.listenStop : styles.listenPlay}
                            onClick={handlePreview}
                            disabled={!player.isReady}
                        >
                            <FontAwesomeIcon icon={player.isPlaying ? faStop : faPlay} />
                            {player.isPlaying
                                ? 'Zatrzymaj'
                                : !player.isReady
                                  ? 'Wczytuję dźwięki…'
                                  : activeColumn?.tablatureColumnNumber
                                    ? 'Odsłuchaj od zaznaczenia'
                                    : 'Odsłuchaj'}
                        </button>
                        <span className={styles.toolLabel}>{newSongBpm} BPM</span>
                    </div>
                    <p className={styles.toolHint}>
                        Kliknij kolumnę w tabulaturze, a potem wybierz narzędzie. Techniki możesz też wpisać w komórce
                        jak w tabach: h7, p5, /7, t7, 7b, 7r, 7~, 7m, 7*, 12&lt;, x. Vibrato do innej techniki: dopisz ~
                        na końcu, np. /7~.
                    </p>
                </section>

                <div className={styles.lines}>
                    {Array.from({ length: numberOfTablatureLines }, (_, i) => (
                        <TablatureEditor
                            key={`tablature-line-${i + 1}`}
                            numberOfStrings={6}
                            isReversed={!thinStringOnTop}
                            insertChordPositions={insertChordPositions}
                            insertColumnDuration={insertColumnDuration}
                            activeColumn={activeColumn}
                            setActiveColumn={setActiveColumn}
                            tablatureLineIndex={i + 1}
                            onChangeTablatureData={handleTablatureDataChange}
                            onChangeDurationData={handleDurationDataChange}
                            formData={formData}
                            setFormData={setFormData}
                            formDataDuration={formDataDuration}
                            setFormDataDuration={setFormDataDuration}
                            playingColumn={playingPosition?.line === i + 1 ? playingPosition.column : null}
                        />
                    ))}
                </div>
                <div className={styles.lineButtons}>
                    <button type="button" className={styles.tool} onClick={handleAddLine}>
                        Dodaj linię
                    </button>
                    {numberOfTablatureLines > 1 && (
                        <button type="button" className={styles.tool} onClick={handleRemoveLine}>
                            Usuń ostatnią linię
                        </button>
                    )}
                </div>

                <div className={styles.saveBar}>
                    <Button type="submit">{song ? 'Zapisz zmiany' : 'Zapisz utwór'}</Button>
                </div>
            </form>
        </div>
    );
};

export { TablatureEditorView };
