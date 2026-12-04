import { Response as ExpressResponse } from 'express';
import { Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { db } from '../db';
import { Song, Comment, Tablature } from '../types/types';
import { isPrivileged } from '../middleware/authorize';
import { recalculateUserStats } from '../utils/userStats';
import { COMMENT_MAX, parseSongInput } from '../utils/validation';

type DbQueryResult<T> = [T[], any];

type RatingEntry = { userId: string; value: number };

// Oceny i liczba komentarzy dla listy utworów: dwa zapytania zamiast filtrowania wszystkiego dla każdego utworu.
async function loadRatingsAndCommentCounts(songIds: string[]) {
    const ratingsBySong = new Map<string, RatingEntry[]>();
    const commentsCount = new Map<string, number>();
    if (!songIds.length) return { ratingsBySong, commentsCount };

    const [ratings]: DbQueryResult<any> = await db.query(
        'SELECT idSong, idUser, rating FROM ratings WHERE idSong IN (?)',
        [songIds],
    );
    for (const r of ratings) {
        const list = ratingsBySong.get(r.idSong) || [];
        list.push({ userId: r.idUser, value: r.rating });
        ratingsBySong.set(r.idSong, list);
    }

    const [counts]: DbQueryResult<any> = await db.query(
        'SELECT idSong, COUNT(*) AS count FROM comments WHERE idSong IN (?) GROUP BY idSong',
        [songIds],
    );
    for (const c of counts) commentsCount.set(c.idSong, Number(c.count));

    return { ratingsBySong, commentsCount };
}

const SONG_SUMMARY_COLUMNS = `s.idSong, s.title, s.idUser, s.default_bpm, s.deleted_by_idUser, s.is_private, u.username`;

// Prywatne utwory widzi tylko właściciel (także administrator ich nie widzi).
const VISIBLE = '(s.is_private = 0 OR s.idUser = ?)';
const canSee = (song: { is_private?: number; idUser: string }, user?: { idUser: string }) =>
    !song.is_private || song.idUser === user?.idUser;
const PRIVATE_NO_SOCIAL = 'Prywatnych utworów nie można oceniać ani komentować.';

// Lista utworów bez tabulatur i treści komentarzy: pełny utwór pobiera GET /api/songs/:id.
const toSongSummary = (
    song: any,
    ratingsBySong: Map<string, RatingEntry[]>,
    commentsCount: Map<string, number>,
) => ({
    idSong: song.idSong,
    songTitle: song.title,
    author: song.username || '',
    idUser: song.idUser,
    rating: ratingsBySong.get(song.idSong) || [],
    place: 0,
    bpm: song.default_bpm,
    deleted_by_idUser: song.deleted_by_idUser || null,
    commentsCount: commentsCount.get(song.idSong) || 0,
    isPrivate: Boolean(song.is_private),
});

export const downloadTablature = async (req: Request, res: ExpressResponse): Promise<void> => {
    const { id } = req.params;
    try {
        const [rows]: DbQueryResult<any> = await db.query(
            'SELECT title, tablature, deleted_by_idUser, is_private, idUser FROM songs WHERE idSong = ?',
            [id],
        );
        if (!rows.length || (rows[0].deleted_by_idUser && !isPrivileged(req.user)) || !canSee(rows[0], req.user)) {
            res.status(404).json({ error: 'Song not found' });
            return;
        }
        const song = rows[0];
        const tablature = JSON.parse(song.tablature);
        // Nagłówek HTTP nie przyjmuje polskich znaków wprost: wersja ASCII jako zapas i pełna nazwa w filename*.
        const filename = `${song.title || 'tablature'}.json`;
        const asciiFilename =
            filename
                .normalize('NFD')
                .replace(/[\u0300-\u036f]/g, '')
                .replace(/ł/g, 'l')
                .replace(/Ł/g, 'L')
                .replace(/[^\x20-\x7e]/g, '_')
                .replace(/["\\]/g, '_') || 'tablature.json';
        res.setHeader(
            'Content-Disposition',
            `attachment; filename="${asciiFilename}"; filename*=UTF-8''${encodeURIComponent(filename).replace(
                /['()*]/g,
                (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase(),
            )}`,
        );
        res.setHeader('Content-Type', 'application/json');
        res.status(200).send(JSON.stringify(tablature, null, 2));
    } catch (err) {
        console.error('Error downloading tablature:', err);
        res.status(500).json({ error: 'Internal server error' });
    }
};
export const getSongById = async (req: Request, res: Response): Promise<void> => {
    try {
        const [rows]: DbQueryResult<any> = await db.query('SELECT * FROM songs WHERE idSong = ?', [req.params.id]);

        if (!rows.length) {
            res.status(404).json({ error: 'Song not found' });
            return;
        }

        const song = rows[0];
        if ((song.deleted_by_idUser && !isPrivileged(req.user)) || !canSee(song, req.user)) {
            res.status(404).json({ error: 'Song not found' });
            return;
        }
        const [ratings]: DbQueryResult<any> = await db.query('SELECT idUser, rating FROM ratings WHERE idSong = ?', [
            song.idSong,
        ]);
        const formattedRatings = ratings.map((r: any) => ({ userId: r.idUser, value: r.rating }));

        const [comments]: DbQueryResult<any> = await db.query(
            `
            SELECT c.idComment, c.content, u.idUser, u.username
            FROM comments c
            JOIN users u ON c.idUser = u.idUser
            WHERE c.idSong = ?
        `,
            [song.idSong],
        );
        const formattedComments = comments.map((c: any) => ({
            idComment: c.idComment,
            content: c.content,
            author: {
                idUser: c.idUser,
                username: c.username,
            },
        }));

        const [userRows]: DbQueryResult<any> = await db.query('SELECT username FROM users WHERE idUser = ?', [
            song.idUser,
        ]);
        const username = userRows.length > 0 ? userRows[0].username : '';

        const formattedSong: Song = {
            idSong: song.idSong,
            songTitle: song.title,
            author: username,
            idUser: song.idUser,
            rating: formattedRatings,
            place: 0,
            tablature: JSON.parse(song.tablature) as Tablature,
            bpm: song.default_bpm,
            deleted_by_idUser: song.deleted_by_idUser || null,
            comments: formattedComments,
            isPrivate: Boolean(song.is_private),
            tone: { type: song.tone_type || 'clean', gain: Number(song.tone_gain ?? 50) },
        };

        res.json(formattedSong);
    } catch (err) {
        console.error('Error fetching song:', err);
        res.status(500).json({ error: 'Internal server error' });
    }
};

export const getAllSongs = async (req: Request, res: Response): Promise<void> => {
    const includeDeleted = req.query.deleted === 'true';
    if (includeDeleted && !isPrivileged(req.user)) {
        res.status(403).json({ error: 'Brak uprawnień' });
        return;
    }

    const [songs]: DbQueryResult<any> = await db.query(
        `SELECT ${SONG_SUMMARY_COLUMNS}
         FROM songs s LEFT JOIN users u ON u.idUser = s.idUser
         WHERE s.deleted_by_idUser ${includeDeleted ? 'IS NOT NULL' : 'IS NULL'} AND ${VISIBLE}
         ORDER BY s.created_at DESC`,
        [req.user?.idUser ?? ''],
    );
    const { ratingsBySong, commentsCount } = await loadRatingsAndCommentCounts(songs.map((s) => s.idSong));
    res.json(songs.map((song) => toSongSummary(song, ratingsBySong, commentsCount)));
};

// Tytuły w bibliotece są unikalne (bez względu na wielkość liter; porównanie robi kolacja MySQL).
// Utwory w koszu nie blokują nowego tytułu, ale przy przywracaniu sprawdzamy konflikt jeszcze raz.
const TITLE_TAKEN = 'W bibliotece jest już utwór o takim tytule. Wybierz inny tytuł.';
const isTitleTaken = async (title: string, exceptId?: string): Promise<boolean> => {
    const [rows]: DbQueryResult<any> = await db.query(
        'SELECT idSong FROM songs WHERE title = ? AND deleted_by_idUser IS NULL AND is_private = 0 AND idSong <> ? LIMIT 1',
        [title, exceptId ?? ''],
    );
    return rows.length > 0;
};

export const createSong = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
    }
    const idUser = req.user.idUser;
    const { song, error } = parseSongInput(req.body);
    if (error || !song) {
        res.status(400).json({ error });
        return;
    }
    const { title, bpm: default_bpm, tablature, tone } = song;
    const isPrivate = req.body.isPrivate === true;

    try {
        // Unikalność tytułów dotyczy publicznej biblioteki; prywatne utwory jej nie blokują.
        if (!isPrivate && (await isTitleTaken(title))) {
            res.status(409).json({ error: TITLE_TAKEN });
            return;
        }
        const idSong = uuidv4();
        await db.query(
            'INSERT INTO songs (idSong, idUser, title, default_bpm, tablature, average_rating, is_private, tone_type, tone_gain) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [idSong, idUser, title, default_bpm, JSON.stringify(tablature), 0.0, isPrivate ? 1 : 0, tone.type, tone.gain],
        );
        res.status(201).json({ idSong });
    } catch (err) {
        console.error('Error creating song:', err);
        res.status(500).json({ error: 'Internal server error' });
    }
};

export const updateSong = async (req: Request, res: Response): Promise<void> => {
    const { deleted_by_idUser } = req.body;
    const { id } = req.params;

    const { song, error } = parseSongInput(req.body);
    if (error || !song) {
        res.status(400).json({ error });
        return;
    }
    const { title, bpm: default_bpm, tablature, tone } = song;
    try {
        const [currentRows]: any = await db.query('SELECT * FROM songs WHERE idSong = ?', [id]);
        if (!currentRows.length) {
            res.status(404).json({ error: 'Song not found' });
            return;
        }
        const currentSong = currentRows[0];

        // Sprawdzamy tylko przy zmianie tytułu, żeby stare duplikaty dało się dalej edytować.
        if (!canSee(currentSong, req.user)) {
            res.status(404).json({ error: 'Song not found' });
            return;
        }
        const titleChanged = String(currentSong.title).trim().toLowerCase() !== title.toLowerCase();
        if (!currentSong.is_private && titleChanged && (await isTitleTaken(title, id))) {
            res.status(409).json({ error: TITLE_TAKEN });
            return;
        }

        const privileged = isPrivileged(req.user);
        if (currentSong.idUser !== req.user?.idUser && !privileged) {
            res.status(403).json({ error: 'Nie możesz edytować cudzego utworu' });
            return;
        }
        if (typeof deleted_by_idUser !== 'undefined') {
            // Przez PUT można tylko przywrócić utwór z kosza (null); do usuwania służy DELETE.
            if (!privileged) {
                res.status(403).json({ error: 'Brak uprawnień do przywracania utworów' });
                return;
            }
            if (deleted_by_idUser !== null) {
                res.status(400).json({ error: 'Nieprawidłowa wartość deleted_by_idUser' });
                return;
            }
        }

        const [historyRows]: any = await db.query(
            'SELECT MAX(version_number) as maxVersion FROM songs_history WHERE idSong = ?',
            [id],
        );
        const newVersion = (historyRows[0]?.maxVersion || 0) + 1;

        const idHistory = uuidv4();
        await db.query(
            'INSERT INTO songs_history (idHistory, idSong, version_number, tablature, edited_by, edited_at) VALUES (?, ?, ?, ?, ?, NOW())',
            [idHistory, id, newVersion, currentSong.tablature, req.user?.idUser || null],
        );

        let query =
            'UPDATE songs SET title = ?, default_bpm = ?, tablature = ?, tone_type = ?, tone_gain = ?, updated_at = CURRENT_TIMESTAMP';
        const params: any[] = [title, default_bpm, JSON.stringify(tablature), tone.type, tone.gain];
        if (typeof deleted_by_idUser !== 'undefined') {
            query += ', deleted_by_idUser = ?';
            params.push(null);
        }
        query += ' WHERE idSong = ?';
        params.push(id);

        await db.query(query, params);
        if (typeof deleted_by_idUser !== 'undefined') {
            await recalculateUserStats(currentSong.idUser);
        }

        res.json({ message: 'Song updated successfully' });
    } catch (err) {
        console.error('Error updating song:', err);
        res.status(500).json({ error: 'Internal server error' });
    }
};

export const deleteSong = async (req: Request, res: Response): Promise<void> => {
    const { id } = req.params;

    if (!req.user?.idUser) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
    }

    try {
        const [rows]: DbQueryResult<any> = await db.query(
            'SELECT idUser FROM songs WHERE idSong = ? AND deleted_by_idUser IS NULL',
            [id],
        );
        if (!rows.length) {
            res.status(404).json({ error: 'Song not found' });
            return;
        }
        if (rows[0].idUser !== req.user.idUser && !isPrivileged(req.user)) {
            res.status(403).json({ error: 'Nie możesz usunąć cudzego utworu' });
            return;
        }

        // updated_at = moment usunięcia; od niego liczy się czas przechowywania w koszu.
        await db.query('UPDATE songs SET deleted_by_idUser = ?, updated_at = CURRENT_TIMESTAMP WHERE idSong = ?', [
            req.user.idUser,
            id,
        ]);
        await recalculateUserStats(rows[0].idUser);

        res.json({ message: 'Song marked as deleted successfully' });
    } catch (err) {
        console.error('Error deleting song:', err);
        res.status(500).json({ error: 'Internal server error' });
    }
};

export const addCommentToSong = async (req: Request, res: Response): Promise<void> => {
    const { songId } = req.params;
    if (!req.user) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
    }
    const idUser = req.user.idUser;
    const content = typeof req.body.content === 'string' ? req.body.content.trim() : '';

    if (!content) {
        res.status(400).json({ error: 'Komentarz nie może być pusty' });
        return;
    }
    if (content.length > COMMENT_MAX) {
        res.status(400).json({ error: `Komentarz może mieć najwyżej ${COMMENT_MAX} znaków` });
        return;
    }

    try {
        const [songRows]: DbQueryResult<any> = await db.query(
            'SELECT idSong, is_private FROM songs WHERE idSong = ? AND deleted_by_idUser IS NULL',
            [songId],
        );
        if (!songRows.length) {
            res.status(404).json({ error: 'Song not found' });
            return;
        }
        if (songRows[0].is_private) {
            res.status(403).json({ error: PRIVATE_NO_SOCIAL });
            return;
        }

        const idComment = uuidv4();
        const sql = `
            INSERT INTO comments (idComment, idSong, idUser, content)
            VALUES (?, ?, ?, ?)
        `;
        await db.query(sql, [idComment, songId, idUser, content]);

        const [comments]: DbQueryResult<any> = await db.query(
            `
            SELECT c.*, u.username 
            FROM comments c
            JOIN users u ON c.idUser = u.idUser
            WHERE c.idComment = ?
        `,
            [idComment],
        );

        if (!comments.length) {
            throw new Error('Failed to retrieve created comment');
        }

        const newComment: Comment = {
            idComment: comments[0].idComment,
            content: comments[0].content,
            author: {
                idUser: comments[0].idUser,
                username: comments[0].username,
            },
        };

        res.status(201).json(newComment);
    } catch (err) {
        console.error('Błąd dodawania komentarza:', err);
        res.status(500).json({ error: 'Błąd serwera' });
    }
};

export const deleteCommentFromSong = async (req: Request, res: Response): Promise<void> => {
    const { songId, commentId } = req.params;

    try {
        const [rows]: DbQueryResult<any> = await db.query(
            'SELECT idUser FROM comments WHERE idComment = ? AND idSong = ?',
            [commentId, songId],
        );
        if (!rows.length) {
            res.status(404).json({ error: 'Komentarz nie znaleziony' });
            return;
        }
        if (rows[0].idUser !== req.user?.idUser && !isPrivileged(req.user)) {
            res.status(403).json({ error: 'Nie możesz usunąć cudzego komentarza' });
            return;
        }

        await db.query('DELETE FROM comments WHERE idComment = ? AND idSong = ?', [commentId, songId]);

        res.json({ message: 'Komentarz usunięty' });
    } catch (err) {
        console.error('Błąd usuwania komentarza:', err);
        res.status(500).json({ error: 'Błąd serwera' });
    }
};

export const getTopRatedSongs = async (_req: Request, res: Response): Promise<void> => {
    const [songs]: DbQueryResult<any> = await db.query(`
        SELECT ${SONG_SUMMARY_COLUMNS},
            COUNT(r.idRating) AS rating_count,
            AVG(r.rating) AS average_rating
        FROM songs s
        LEFT JOIN users u ON u.idUser = s.idUser
        LEFT JOIN ratings r ON s.idSong = r.idSong
        WHERE s.deleted_by_idUser IS NULL AND s.is_private = 0
        GROUP BY s.idSong
    `);

    const rated = songs.filter((s: any) => Number(s.rating_count) > 0);
    if (rated.length === 0) {
        res.json([]);
        return;
    }

    // Średnia ważona (jak w rankingach typu IMDb): utwór z jedną oceną 5 nie wyprzedza utworu z wieloma ocenami 4,8.
    const totalRatings = rated.reduce((sum: number, s: any) => sum + Number(s.rating_count), 0);
    const totalScore = rated.reduce((sum: number, s: any) => sum + Number(s.average_rating) * Number(s.rating_count), 0);
    const globalAverage = totalScore / totalRatings;
    const m = totalRatings / songs.length;

    const top = rated
        .map((song: any) => {
            const v = Number(song.rating_count);
            const r = Number(song.average_rating);
            return { song, score: (v / (v + m)) * r + (m / (v + m)) * globalAverage };
        })
        .sort((a, b) => b.score - a.score)
        .slice(0, 3);

    const { ratingsBySong, commentsCount } = await loadRatingsAndCommentCounts(top.map((t) => t.song.idSong));
    res.json(
        top.map(({ song, score }, idx) => ({
            ...toSongSummary(song, ratingsBySong, commentsCount),
            averageRating: score,
            place: idx + 1,
        })),
    );
};

export const saveLastPlayedSong = async (req: Request, res: Response) => {
    try {
        const idUser = req.user?.idUser;
        const { idSong } = req.body;

        if (!idUser || !idSong) {
            res.status(400).json({ message: 'idSong jest wymagane' });
            return;
        }

        const [existing] = await db.query(
            'SELECT idLastPlayedSong FROM lastplayedsongs WHERE idUser = ? AND idSong = ?',
            [idUser, idSong],
        );

        if ((existing as any[]).length > 0) {
            await db.query(
                'UPDATE lastplayedsongs SET lastPlayed = CURRENT_TIMESTAMP WHERE idUser = ? AND idSong = ?',
                [idUser, idSong],
            );
        } else {
            const idLastPlayedSong = uuidv4();
            await db.query(
                'INSERT INTO lastplayedsongs (idLastPlayedSong, idUser, idSong, lastPlayed) VALUES (?, ?, ?, CURRENT_TIMESTAMP)',
                [idLastPlayedSong, idUser, idSong],
            );
        }

        res.status(200).json({ message: 'Last played song saved' });
    } catch (error) {
        console.error('Error in saveLastPlayedSong:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};

export const getLastPlayedSongs = async (req: Request, res: Response) => {
    const { idUser } = req.params;
    const [songs]: DbQueryResult<any> = await db.query(
        `SELECT ${SONG_SUMMARY_COLUMNS}
         FROM lastplayedsongs lp
         JOIN songs s ON s.idSong = lp.idSong
         LEFT JOIN users u ON u.idUser = s.idUser
         WHERE lp.idUser = ? AND s.deleted_by_idUser IS NULL AND (s.is_private = 0 OR s.idUser = lp.idUser)
         ORDER BY lp.lastPlayed DESC
         LIMIT 3`,
        [idUser],
    );
    const { ratingsBySong, commentsCount } = await loadRatingsAndCommentCounts(songs.map((s) => s.idSong));
    res.json(songs.map((song) => toSongSummary(song, ratingsBySong, commentsCount)));
};

export const rateSong = async (req: Request, res: Response): Promise<void> => {
    const { id } = req.params;
    if (!req.user) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
    }
    const idUser = req.user.idUser;
    const rating = Number(req.body.rating);

    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
        res.status(400).json({ error: 'Ocena musi być liczbą całkowitą od 1 do 5' });
        return;
    }

    try {
        const [songRows]: DbQueryResult<any> = await db.query(
            'SELECT idUser, is_private FROM songs WHERE idSong = ? AND deleted_by_idUser IS NULL',
            [id],
        );
        if (!songRows.length) {
            res.status(404).json({ error: 'Song not found' });
            return;
        }
        if (songRows[0].is_private) {
            res.status(403).json({ error: PRIVATE_NO_SOCIAL });
            return;
        }

        const [existing]: any = await db.query('SELECT * FROM ratings WHERE idUser = ? AND idSong = ?', [idUser, id]);
        if (existing.length > 0) {
            await db.query('UPDATE ratings SET rating = ? WHERE idUser = ? AND idSong = ?', [rating, idUser, id]);
        } else {
            const idRating = uuidv4();
            await db.query('INSERT INTO ratings (idRating, idUser, idSong, rating) VALUES (?, ?, ?, ?)', [
                idRating,
                idUser,
                id,
                rating,
            ]);
        }
        const [avgRows]: any = await db.query('SELECT AVG(rating) as avg FROM ratings WHERE idSong = ?', [id]);
        const avg = avgRows[0]?.avg || 0;
        await db.query('UPDATE songs SET average_rating = ? WHERE idSong = ?', [avg, id]);
        await recalculateUserStats(songRows[0].idUser);

        res.status(200).json({ message: 'Ocena zapisana' });
    } catch (err) {
        console.error('Błąd przy ocenianiu utworu:', err);
        res.status(500).json({ error: 'Błąd serwera' });
    }
};

export const getSongHistoryVersion = async (req: Request, res: Response): Promise<void> => {
    const { id, version } = req.params;
    try {
        const [owner]: any = await db.query('SELECT idUser, is_private FROM songs WHERE idSong = ?', [id]);
        if (owner.length && !canSee(owner[0], req.user)) {
            res.status(404).json({ error: 'History version not found' });
            return;
        }
        const [rows]: any = await db.query('SELECT * FROM songs_history WHERE idSong = ? AND version_number = ?', [
            id,
            version,
        ]);
        if (!rows.length) {
            res.status(404).json({ error: 'History version not found' });
            return;
        }
        const historyVersion = rows[0];
        res.json({
            idHistory: historyVersion.idHistory,
            idSong: historyVersion.idSong,
            version_number: historyVersion.version_number,
            tablature: JSON.parse(historyVersion.tablature),
            edited_by: historyVersion.edited_by,
            edited_at: historyVersion.edited_at,
        });
    } catch (err) {
        console.error('Error fetching song history version:', err);
        res.status(500).json({ error: 'Internal server error' });
    }
};

export const getSongHistoryVersions = async (req: Request, res: Response): Promise<void> => {
    const { id } = req.params;
    try {
        const [rows]: any = await db.query(
            'SELECT version_number, edited_at FROM songs_history WHERE idSong = ? ORDER BY version_number ASC',
            [id],
        );
        if (!rows.length) {
            res.json([]);
            return;
        }
        const versions = rows.map((row: any) => ({
            version_number: row.version_number,
            edited_at: row.edited_at,
        }));
        res.json(versions);
    } catch (err) {
        console.error('Error fetching song history versions:', err);
        res.status(500).json({ error: 'Internal server error' });
    }
};

// Moderator uznaje zgłoszenia utworu za rozpatrzone (utwór zostaje, zgłoszenia znikają).
export const dismissSongReports = async (req: Request, res: Response): Promise<void> => {
    const [result]: any = await db.query('DELETE FROM reported_songs WHERE idSong = ?', [req.params.id]);
    res.json({ message: 'Zgłoszenia zostały odrzucone', removed: result?.affectedRows || 0 });
};

export const restoreSong = async (req: Request, res: Response): Promise<void> => {
    const [rows]: DbQueryResult<any> = await db.query(
        'SELECT idUser, title, is_private FROM songs WHERE idSong = ? AND deleted_by_idUser IS NOT NULL',
        [req.params.id],
    );
    if (!rows.length) {
        res.status(404).json({ error: 'Utworu nie ma w koszu' });
        return;
    }
    if (!rows[0].is_private && (await isTitleTaken(rows[0].title, req.params.id))) {
        res.status(409).json({
            error: 'Nie można przywrócić: w bibliotece jest już utwór o tym tytule. Zmień tytuł jednego z nich.',
        });
        return;
    }
    await db.query('UPDATE songs SET deleted_by_idUser = NULL, updated_at = CURRENT_TIMESTAMP WHERE idSong = ?', [
        req.params.id,
    ]);
    await recalculateUserStats(rows[0].idUser);
    res.json({ message: 'Utwór został przywrócony' });
};

export const getAllReportedSongs = async (req: Request, res: Response): Promise<void> => {
    const [rows]: DbQueryResult<any> = await db.query('SELECT * FROM reported_songs');
    res.json(rows);
};

