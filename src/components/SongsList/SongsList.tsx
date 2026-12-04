import styles from 'components/SongsList/SongsList.module.scss';
import { SongTile } from 'components/SongTile/SongTile';
import { SongSummary } from 'types';

type SongsListProps = {
    isVertical?: boolean;
    songs: SongSummary[];
    searchTerm?: string;
    isShowingFavourites?: boolean;
};

const SongsList = ({ isVertical, songs = [], searchTerm }: SongsListProps) => {
    const filteredSongs = Array.isArray(songs)
        ? songs.filter((song) => (searchTerm ? song.songTitle.toLowerCase().includes(searchTerm.toLowerCase()) : true))
        : [];

    if (filteredSongs.length === 0) {
        return <p className={styles.empty}>Brak utworów do pokazania.</p>;
    }

    return (
        <div className={isVertical ? styles.verticalList : styles.horizontalList}>
            {filteredSongs.map((song) => (
                <SongTile key={song.idSong} song={song} isLarge={isVertical ? true : false} />
            ))}
        </div>
    );
};

export { SongsList };
