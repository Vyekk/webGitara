// Techniki gry zapisane przy nucie. Legato (hammer, pull, slide) dotyczy przejścia
// z poprzedniej nuty na tej samej strunie do tej nuty.
export type Technique =
    | 'hammer'
    | 'pull'
    | 'slideUp'
    | 'slideDown'
    | 'bend'
    | 'release'
    | 'vibrato'
    | 'mute'
    | 'dead'
    | 'tap'
    | 'harmonic'
    | 'pinch';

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
          technique?: Technique;
          // Podciągnięcie / puszczenie: o ile półtonów (1 = pół tonu, 2 = cały ton, 3 = półtora tonu).
          bend?: number;
          // Przebieg podciągnięcia z pliku Rocksmitha: [część czasu dźwięku 0–1, półtony], np. podciągnij i puść.
          bendPoints?: [number, number][];
          // Vibrato razem z inną techniką (np. slide albo podciągnięcie z vibrato).
          vibrato?: boolean;
          // Jak długo dźwięk wybrzmiewa (w ćwierćnutach), jeśli dłużej niż jego krok.
          sustain?: number;
      };

export type Step = TabNote[];
export type Tablature = Step[];

// Brzmienie gitary w utworze: czyste, lekki przester (crunch) albo mocny (metal); gain 0–100.
export type ToneType = 'clean' | 'crunch' | 'distortion';
export type SongTone = { type: ToneType; gain: number };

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
    // Prywatny utwór (np. import z Rocksmitha): widzi go tylko właściciel, nie trafia do biblioteki.
    isPrivate?: boolean;
    tone?: SongTone;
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
    // Struna klikniętej komórki (do nakładania techniki z paska narzędzi).
    tablatureString?: number | null;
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
