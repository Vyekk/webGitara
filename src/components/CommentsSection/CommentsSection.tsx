import styles from 'components/CommentsSection/CommentsSection.module.scss';
import { useEffect, useState } from 'react';
import { Song, SongSummary } from 'types';
import useRequiredUser from 'utils/useRequiredUser';
import { useSongs } from 'context/SongsContext';
import { v4 as uuidv4 } from 'uuid';
import { SongsService } from 'services/SongsService';

type CommentsSectionProps = {
    song: SongSummary;
};

const CommentsSection = ({ song }: CommentsSectionProps) => {
    const [commentedSong, setCommentedSong] = useState<Song | null>(null);
    const [isCommenting, setIsCommenting] = useState(false);
    const { addCommentToSong, deleteCommentFromSong } = useSongs();
    const songsService = new SongsService();
    const user = useRequiredUser();

    // Lista utworów nie zawiera treści komentarzy, więc pobieramy pełny utwór.
    useEffect(() => {
        new SongsService().getSongById(song.idSong).then(setCommentedSong);
    }, [song.idSong]);

    const canModerate = Array.isArray(user.roles) && (user.roles.includes('admin') || user.roles.includes('moderator'));

    const handleAddComment = () => {
        setIsCommenting(true);
    };

    const handleSendComment = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const target = e.target as HTMLFormElement;

        const newComment = {
            idComment: uuidv4(),
            content: target.commentContent.value,
            author: {
                idUser: user.idUser,
                username: user.username,
            },
        };

        await addCommentToSong(song.idSong, newComment);
        const updatedSong = await songsService.getSongById(song.idSong);
        if (updatedSong) setCommentedSong(updatedSong);
        setIsCommenting(false);
    };

    const handleDeleteComment = async (commentId: string) => {
        await deleteCommentFromSong(song.idSong, commentId);
        const updatedSong = await songsService.getSongById(song.idSong);
        if (updatedSong) setCommentedSong(updatedSong);
    };
    return (
        <div className={styles.wrapper}>
            <div className={styles.head}>
                <div>
                    <h2 className={styles.title}>{song.songTitle}</h2>
                    <p className={styles.subtitle}>Komentarze</p>
                </div>
                {!isCommenting && (
                    <button type="button" className={styles.primary} onClick={handleAddComment}>
                        Dodaj komentarz
                    </button>
                )}
            </div>
            {isCommenting && (
                <form onSubmit={handleSendComment} className={styles.form}>
                    <label className={styles.label}>
                        Twój komentarz (do 100 znaków)
                        <textarea
                            maxLength={100}
                            name="commentContent"
                            className={styles.textarea}
                            required
                            autoFocus
                        />
                    </label>
                    <div className={styles.formButtons}>
                        <button type="submit" className={styles.primary}>
                            Wyślij
                        </button>
                        <button type="button" className={styles.secondary} onClick={() => setIsCommenting(false)}>
                            Anuluj
                        </button>
                    </div>
                </form>
            )}
            {commentedSong && !commentedSong.comments?.length && (
                <p className={styles.empty}>Nikt jeszcze nie skomentował tego utworu. Napisz pierwszy komentarz.</p>
            )}
            <ul className={styles.list}>
                {commentedSong?.comments?.map((comment) => (
                    <li className={styles.comment} key={comment.idComment}>
                        <span className={styles.avatar} aria-hidden="true">
                            {comment.author.username.slice(0, 1).toUpperCase()}
                        </span>
                        <div className={styles.body}>
                            <span className={styles.author}>{comment.author.username}</span>
                            <p className={styles.content}>{comment.content}</p>
                        </div>
                        {(user.idUser === comment.author.idUser || canModerate) && (
                            <button
                                type="button"
                                className={styles.delete}
                                aria-label={`Usuń komentarz użytkownika ${comment.author.username}`}
                                onClick={() => handleDeleteComment(comment.idComment)}
                            >
                                Usuń
                            </button>
                        )}
                    </li>
                ))}
            </ul>
        </div>
    );
};

export { CommentsSection };
