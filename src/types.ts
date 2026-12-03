export type TabNote =
    | {
          rest: true;
          duration: string;
          guitarString?: never;
          guitarFret?: never;
      }
    | {
          rest?: false;
          duration: string;
          guitarString: number;
          guitarFret: number;
      };

export type Step = TabNote[];
export type Tablature = Step[];

export type Song = {
    idSong: string;
    songTitle: string;
    author: string;
    idUser?: string;
    rating: { userId: string; value: number }[];
    place: number;
    comments?: Comment[];
    deleted_by_idUser?: string | null;
    tablature: Tablature;
    bpm: number;
};

// Utwór na liście (biblioteka, ranking, ostatnio grane): bez tabulatury i treści komentarzy,
// tylko ich liczba. Pełny utwór pobiera się po otwarciu (GET /api/songs/:id).
export type SongSummary = Omit<Song, 'tablature' | 'comments'> & { commentsCount?: number };

export type ChordPosition = {
    guitarString: number;
    guitarFret: number | null | string;
};

export type TablatureActiveLineColumn = {
    tablatureLineNumber: number;
    tablatureColumnNumber: string | null;
};

export type User = {
    idUser: string;
    username: string;
    email: string;
    isActivated: boolean;
    created_at: string;
    average_published_song_rating: number;
    number_of_ratings_received: number;
    roles: string[];
};

export type InfoMessage = {
    message: string | null;
};

export type Comment = {
    idComment: string;
    content: string;
    author: {
        idUser: string;
        username: string;
    };
};

export type LastPlayedEntry = {
    idUser: string;
    idSong: string;
    lastPlayed: string;
};

export type AuthData = {
    user: User;
    favourites?: string[];
    reportedSongs?: string[];
};

export type Credentials = {
    username: string;
    password: string;
};
