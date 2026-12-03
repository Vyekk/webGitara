import Button from 'components/Button/Button';
import styles from 'components/CommentsSection/CommentsSection.module.scss';
import SongsLibrary from 'components/SongsLibrary/SongsLibrary';
import { ModalContext } from 'components/Modal/ModalContext';
import Title from 'components/Title/Title';
import { useContext, useEffect, useState } from 'react';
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
    const { openModal, setModal } = useContext(ModalContext);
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

    const handleBackToLibrary = () => {
        setModal(<SongsLibrary />);
        openModal();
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
        <div className={styles.commentsSectionWrapper}>
            <div className={styles.commentsTopSectionWraper}>
                <Button transparent onClick={handleBackToLibrary}>
                    Wróć do biblioteki
                </Button>
                <Title tag="h3">{song.songTitle}</Title>
                <Button transparent onClick={handleAddComment}>
                    Dodaj komentarz
                </Button>
            </div>
            <div className={styles.commentsWrapper}>
                {isCommenting && (
                    <div className={styles.commentFormWrapper}>
                        <form onSubmit={handleSendComment} className={styles.commentForm}>
                            <Title tag="h4" orange>
                                Dodaj komentarz
                            </Title>
                            <textarea
                                maxLength={100}
                                title="commmentContent"
                                name="commentContent"
                                className={styles.commentTextArea}
                                placeholder="Wpisz komentarz (max 100 znaków)"
                                required
                            ></textarea>
                            <div className={styles.addCommentButtonsWrapper}>
                                <Button type="submit">Wyślij</Button>
                                <Button isDark onClick={() => setIsCommenting(false)}>
                                    Anuluj
                                </Button>
                            </div>
                        </form>
                    </div>
                )}
                <Title tag="h4" orange>
                    Komentarze
                </Title>
                {commentedSong && !commentedSong.comments?.length && (
                    <div className={styles.noComments}>Brak komentarzy</div>
                )}
                {commentedSong?.comments?.map((comment, index) => (
                    <div className={styles.commentContainer} key={index}>
                        <div className={styles.comment}>
                            <div className={styles.commentContent}>{comment.content}</div>
                            <div className={styles.commentAuthor}>{comment.author.username}</div>
                            <div
                                className={`${styles.deleteCommentButton} ${
                                    user.idUser === comment.author.idUser || canModerate ? styles.show : ''
                                }`}
                                onClick={() => handleDeleteComment(comment.idComment)}
                            >
                                X
                            </div>
                        </div>
                        <div className={styles.commentAuthorAvatar}></div>
                    </div>
                ))}
            </div>
        </div>
    );
};

export { CommentsSection };
