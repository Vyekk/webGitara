import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faMagnifyingGlass, faPlus } from '@fortawesome/free-solid-svg-icons';
import { SongsList } from 'components/SongsList/SongsList';
import { useSongs } from 'context/SongsContext';
import { useAuth } from 'context/AuthContext';
import useRequiredUser from 'utils/useRequiredUser';
import { SongSummary } from 'types';
import styles from './SongsLibrary.module.scss';

interface SongsLibraryProps {
    isShowingDeletedSongs?: boolean;
}

type Filter = 'all' | 'mine' | 'favourites' | 'deleted' | 'reported';

const LIBRARY_FILTERS: { id: Filter; label: string }[] = [
    { id: 'all', label: 'Wszystkie' },
    { id: 'mine', label: 'Moje utwory' },
    { id: 'favourites', label: 'Ulubione' },
];

const TRASH_FILTERS: { id: Filter; label: string }[] = [
    { id: 'deleted', label: 'Usunięte' },
    { id: 'reported', label: 'Zgłoszone' },
];

const SongsLibrary = ({ isShowingDeletedSongs }: SongsLibraryProps) => {
    const [filter, setFilter] = useState<Filter>(isShowingDeletedSongs ? 'deleted' : 'all');
    const [searchTerm, setSearchTerm] = useState('');
    const { songs, getDeletedSongs, reportedSongIds } = useSongs();
    const { isFavourite } = useAuth();
    const user = useRequiredUser();
    const filters = isShowingDeletedSongs ? TRASH_FILTERS : LIBRARY_FILTERS;

    useEffect(() => setFilter(isShowingDeletedSongs ? 'deleted' : 'all'), [isShowingDeletedSongs]);

    const visible = useMemo(() => {
        let list: SongSummary[];
        switch (filter) {
            case 'mine':
                list = songs.filter((s) => s.idUser === user.idUser);
                break;
            case 'favourites':
                list = songs.filter((s) => isFavourite(s.idSong));
                break;
            case 'deleted':
                list = getDeletedSongs();
                break;
            case 'reported':
                list = songs.filter((s) => reportedSongIds.includes(s.idSong));
                break;
            default:
                list = songs;
        }
        const term = searchTerm.trim().toLowerCase();
        return term
            ? list.filter((s) => s.songTitle.toLowerCase().includes(term) || s.author.toLowerCase().includes(term))
            : list;
    }, [filter, songs, searchTerm, user.idUser, isFavourite, getDeletedSongs, reportedSongIds]);

    return (
        <div className={styles.page}>
            <div className={styles.head}>
                <div>
                    <h1 className={styles.title}>{isShowingDeletedSongs ? 'Kosz i zgłoszenia' : 'Biblioteka'}</h1>
                    <p className={styles.subtitle}>
                        {isShowingDeletedSongs
                            ? 'Usunięte utwory znikają na stałe po 30 dniach. Zgłoszone możesz odrzucić albo usunąć.'
                            : `${songs.length} ${songs.length === 1 ? 'utwór' : 'utworów'} od społeczności webGitary`}
                    </p>
                </div>
                {!isShowingDeletedSongs && (
                    <Link to="/play/edit" className={styles.newSong}>
                        <FontAwesomeIcon icon={faPlus} /> Nowy utwór
                    </Link>
                )}
            </div>
            <div className={styles.toolbar}>
                <label className={styles.search}>
                    <FontAwesomeIcon icon={faMagnifyingGlass} aria-hidden="true" />
                    <span className={styles.srOnly}>Szukaj utworu</span>
                    <input
                        type="search"
                        placeholder="Szukaj po tytule albo autorze"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                    />
                </label>
                <div className={styles.filters} role="group" aria-label="Filtr">
                    {filters.map((f) => (
                        <button
                            key={f.id}
                            type="button"
                            className={styles.filter}
                            aria-pressed={filter === f.id}
                            onClick={() => setFilter(f.id)}
                        >
                            {f.label}
                        </button>
                    ))}
                </div>
            </div>
            <SongsList songs={visible} />
        </div>
    );
};

export default SongsLibrary;
