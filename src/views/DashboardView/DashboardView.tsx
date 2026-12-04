import { SongsList } from 'components/SongsList/SongsList';
import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { SongSummary } from 'types';
import styles from 'views/DashboardView/Dashboard.module.scss';
import { useSongs } from 'context/SongsContext';
import { useAuth } from 'context/AuthContext';
import { loadLastProgress } from 'player/preferences';

const DashboardView = () => {
    const [bestSongsList, setBestSongsList] = useState<SongSummary[]>([]);
    const [lastPlayedSongsList, setLastPlayedSongsList] = useState<SongSummary[]>([]);
    const { getTopRated } = useSongs();
    const { user, getLastPlayedSongs } = useAuth();
    const location = useLocation();
    const progress = loadLastProgress();

    useEffect(() => {
        let cancelled = false;
        const fetchData = async () => {
            const [top, last] = await Promise.all([
                getTopRated ? getTopRated() : Promise.resolve([]),
                getLastPlayedSongs(),
            ]);
            if (cancelled) return;
            setBestSongsList(top || []);
            setLastPlayedSongsList(last || []);
        };
        fetchData();
        return () => {
            cancelled = true;
        };
    }, [location]);

    const percent = progress && progress.steps > 0 ? Math.round(((progress.step + 1) / progress.steps) * 100) : 0;

    return (
        <div className={styles.wrapper}>
            <header className={styles.greeting}>
                <h1 className={styles.title}>Cześć{user ? `, ${user.username}` : ''}</h1>
                <p className={styles.lead}>Wybierz utwór i zacznij ćwiczyć. Tempo zmienisz w każdej chwili.</p>
            </header>

            <div className={styles.top}>
                {progress ? (
                    <section className={styles.resume} aria-labelledby="resume-title">
                        <p className={styles.resumeLabel}>Graj dalej</p>
                        <h2 id="resume-title" className={styles.resumeTitle}>
                            {progress.title}
                        </h2>
                        <p className={styles.resumeMeta}>
                            {progress.author} · krok {progress.step + 1} z {progress.steps} · {progress.bpm} BPM
                        </p>
                        <div className={styles.progressBar} aria-hidden="true">
                            <span style={{ width: `${percent}%` }} />
                        </div>
                        <Link className={styles.resumeButton} to={`/play/guitar/${progress.idSong}?wznow=1`}>
                            Wróć do ćwiczenia
                        </Link>
                    </section>
                ) : (
                    <section className={styles.resume} aria-labelledby="resume-title">
                        <p className={styles.resumeLabel}>Pierwsze kroki</p>
                        <h2 id="resume-title" className={styles.resumeTitle}>
                            Zacznij od biblioteki
                        </h2>
                        <p className={styles.resumeMeta}>
                            Wybierz utwór, a tutaj pojawi się miejsce, w którym skończyłeś.
                        </p>
                        <Link className={styles.resumeButton} to="/play/biblioteka">
                            Otwórz bibliotekę
                        </Link>
                    </section>
                )}

                <section className={styles.howTo} aria-labelledby="howto-title">
                    <h2 id="howto-title" className={styles.sectionTitle}>
                        Jak ćwiczyć
                    </h2>
                    <ol className={styles.steps}>
                        <li>Zacznij w wolnym tempie, nawet 60% docelowego.</li>
                        <li>Trudny fragment zapętl (klawisze A i B) i powtarzaj.</li>
                        <li>Włącz trener tempa – podniesie BPM po każdym przejściu pętli.</li>
                        <li>Spacja to start i pauza, strzałki przesuwają o krok.</li>
                    </ol>
                </section>
            </div>

            <section className={styles.listSection} aria-labelledby="top-title">
                <div className={styles.sectionHead}>
                    <h2 id="top-title" className={styles.sectionTitle}>
                        Najpopularniejsze
                    </h2>
                    <Link className={styles.more} to="/play/biblioteka">
                        Cała biblioteka
                    </Link>
                </div>
                <SongsList songs={bestSongsList} />
            </section>

            <section className={styles.listSection} aria-labelledby="last-title">
                <div className={styles.sectionHead}>
                    <h2 id="last-title" className={styles.sectionTitle}>
                        Ostatnio grane
                    </h2>
                </div>
                <SongsList songs={lastPlayedSongsList} />
            </section>
        </div>
    );
};

export default DashboardView;
