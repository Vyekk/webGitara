import { ReactNode, useContext, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
    faCheck,
    faComment,
    faFlag,
    faHeart,
    faPenToSquare,
    faPlay,
    faTrash,
    faTrashCanArrowUp,
} from '@fortawesome/free-solid-svg-icons';
import { CommentsSection } from 'components/CommentsSection/CommentsSection';
import { ModalContext } from 'components/Modal/ModalContext';
import { Rating } from 'components/Rating/Rating';
import { SongSummary } from 'types';
import { useSongs } from 'context/SongsContext';
import { useAuth } from 'context/AuthContext';
import useRequiredUser from 'utils/useRequiredUser';
import styles from 'components/SongTile/SongTile.module.scss';

type SongTileProps = {
    song: SongSummary;
    isLarge?: boolean;
};

const SongTile = ({ song }: SongTileProps) => {
    const [errorMessage, setErrorMessage] = useState<{ message: string }>({ message: '' });
    const { openModal, setModal } = useContext(ModalContext);
    const navigate = useNavigate();
    const { deleteSong, restoreSong, reportedSongIds, dismissReports, canModerate } = useSongs();
    const user = useRequiredUser();
    const { toggleFavourite, isFavourite, toggleReported, isReported, saveLastPlayedSong } = useAuth();
    const liked = isFavourite(song.idSong);
    const reported = isReported(song.idSong);
    const isDeleted = !!song.deleted_by_idUser;
    const isOwner = user.idUser === song.idUser;
    const canManage = (canModerate || isOwner) && !isDeleted;

    const showError = (message: string) => setErrorMessage({ message });

    const handleOpenModal = (content: ReactNode) => {
        setModal(content);
        openModal();
    };

    useEffect(() => {
        if (errorMessage.message) {
            handleOpenModal(<div className={styles.errorMessage}>{errorMessage.message}</div>);
        }
    }, [errorMessage]);

    const play = () => {
        if (isDeleted) return;
        saveLastPlayedSong(song.idSong);
        navigate(`/play/guitar/${song.idSong}`);
    };

    const handleLike = () =>
        toggleFavourite(song.idSong).catch(() => showError('Nie udało się zapisać ulubionych. Spróbuj ponownie.'));

    const handleReport = () => {
        if (!reported && !window.confirm(`Zgłosić utwór „${song.songTitle}” moderatorom?`)) return;
        toggleReported(song.idSong).catch(() => showError('Nie udało się zapisać zgłoszenia. Spróbuj ponownie.'));
    };

    const handleDelete = () => {
        if (!canManage) {
            showError('Nie masz uprawnień do usunięcia tego utworu.');
            return;
        }
        if (!window.confirm(`Usunąć utwór „${song.songTitle}”? Trafi do kosza.`)) return;
        deleteSong(song.idSong).catch(() => showError('Nie udało się usunąć utworu.'));
    };

    const handleRestore = () =>
        restoreSong(song.idSong).catch((e: unknown) =>
            showError(e instanceof Error ? e.message : 'Nie udało się przywrócić utworu.'),
        );

    const handleDismissReports = () => {
        const question = `Uznać zgłoszenia utworu „${song.songTitle}” za bezpodstawne? Utwór zostanie.`;
        if (!window.confirm(question)) return;
        dismissReports(song.idSong).catch(() => showError('Nie udało się odrzucić zgłoszeń.'));
    };

    return (
        <article className={`${styles.songTile} ${isDeleted ? styles.deleted : ''}`}>
            <div className={styles.top}>
                <button type="button" className={styles.titleButton} onClick={play} disabled={isDeleted}>
                    <span className={styles.title}>{song.songTitle}</span>
                    <span className={styles.author}>{song.author}</span>
                </button>
                {song.place > 0 ? (
                    <span
                        className={`${styles.place} ${styles[`place${song.place}`]}`}
                        aria-label={`Miejsce ${song.place}`}
                    >
                        {song.place}
                    </span>
                ) : (
                    !isDeleted && (
                        <button
                            type="button"
                            className={`${styles.icon} ${liked ? styles.liked : ''}`}
                            aria-pressed={liked}
                            aria-label={liked ? 'Usuń z ulubionych' : 'Dodaj do ulubionych'}
                            onClick={handleLike}
                        >
                            <FontAwesomeIcon icon={faHeart} />
                        </button>
                    )
                )}
            </div>
            {song.isPrivate ? (
                <p className={styles.private}>Prywatny: widzisz go tylko Ty</p>
            ) : (
                <Rating song={song} />
            )}
            <div className={styles.actions}>
                {!isDeleted && (
                    <button type="button" className={styles.play} onClick={play}>
                        <FontAwesomeIcon icon={faPlay} /> Graj
                    </button>
                )}
                {!isDeleted && !song.isPrivate && (
                    <button
                        type="button"
                        className={styles.textIcon}
                        onClick={() => handleOpenModal(<CommentsSection song={song} />)}
                        aria-label={`Komentarze (${song.commentsCount ?? 0})`}
                    >
                        <FontAwesomeIcon icon={faComment} /> {song.commentsCount ?? 0}
                    </button>
                )}
                <span className={styles.spacer} />
                {canManage && (
                    <>
                        <button
                            type="button"
                            className={styles.icon}
                            aria-label="Edytuj utwór"
                            onClick={() => navigate(`/play/edit/${song.idSong}`)}
                        >
                            <FontAwesomeIcon icon={faPenToSquare} />
                        </button>
                        <button type="button" className={styles.icon} aria-label="Usuń utwór" onClick={handleDelete}>
                            <FontAwesomeIcon icon={faTrash} />
                        </button>
                    </>
                )}
                {!isOwner && !isDeleted && song.place === 0 && (
                    <button
                        type="button"
                        className={`${styles.icon} ${reported ? styles.reported : ''}`}
                        aria-pressed={reported}
                        aria-label={reported ? 'Cofnij zgłoszenie' : 'Zgłoś utwór'}
                        onClick={handleReport}
                    >
                        <FontAwesomeIcon icon={faFlag} />
                    </button>
                )}
                {canModerate && !isDeleted && reportedSongIds.includes(song.idSong) && (
                    <button
                        type="button"
                        className={styles.icon}
                        aria-label="Odrzuć zgłoszenia"
                        onClick={handleDismissReports}
                    >
                        <FontAwesomeIcon icon={faCheck} />
                    </button>
                )}
                {canModerate && isDeleted && (
                    <button type="button" className={styles.restore} onClick={handleRestore}>
                        <FontAwesomeIcon icon={faTrashCanArrowUp} /> Przywróć
                    </button>
                )}
            </div>
        </article>
    );
};

export { SongTile };
