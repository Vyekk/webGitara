import { useState } from 'react';
import { SongSummary } from 'types';
import useRequiredUser from 'utils/useRequiredUser';
import { useSongs } from 'context/SongsContext';
import styles from './Rating.module.scss';

// Średnia ocen jako gwiazdki; najechanie lub fokus pokazuje podgląd, kliknięcie zapisuje Twoją ocenę.
const Rating = ({ song }: { song: SongSummary }) => {
    const user = useRequiredUser();
    const { rateSong } = useSongs();
    const [preview, setPreview] = useState<number | null>(null);
    const ratings = Array.isArray(song.rating) ? song.rating : [];
    const mine = ratings.find((r) => r.userId === user.idUser)?.value ?? 0;
    const average = ratings.length ? ratings.reduce((sum, r) => sum + r.value, 0) / ratings.length : 0;
    const shown = preview ?? Math.round(average);
    const canRate = !song.deleted_by_idUser;

    const handleRate = async (value: number) => {
        try {
            await rateSong(song.idSong, value);
        } catch (error) {
            console.error('Błąd przy ocenianiu:', error);
        }
    };

    return (
        <div className={styles.rating}>
            <div className={styles.stars} role="group" aria-label="Oceń utwór" onMouseLeave={() => setPreview(null)}>
                {[1, 2, 3, 4, 5].map((value) => (
                    <button
                        key={value}
                        type="button"
                        className={`${styles.star} ${value <= shown ? styles.full : ''}`}
                        aria-label={`Oceń na ${value} z 5`}
                        aria-pressed={mine === value}
                        disabled={!canRate}
                        onMouseEnter={() => setPreview(value)}
                        onFocus={() => setPreview(value)}
                        onBlur={() => setPreview(null)}
                        onClick={() => handleRate(value)}
                    />
                ))}
            </div>
            <span className={styles.text}>
                {ratings.length ? `${average.toFixed(1)} (${ratings.length})` : 'brak ocen'}
                {mine > 0 && <span className={styles.mine}>Twoja: {mine}</span>}
            </span>
        </div>
    );
};

export { Rating };
