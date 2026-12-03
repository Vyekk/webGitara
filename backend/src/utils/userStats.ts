import { RowDataPacket } from 'mysql2';
import { db } from '../db';

// Przelicza średnią ocen i liczbę ocen utworów danego autora (bez utworów w koszu).
export async function recalculateUserStats(idUser: string): Promise<{ average: number; count: number }> {
    const [result] = await db.query(
        `SELECT COALESCE(AVG(r.rating), 0) AS average, COUNT(r.idRating) AS count
         FROM songs s
         JOIN ratings r ON s.idSong = r.idSong
         WHERE s.idUser = ? AND s.deleted_by_idUser IS NULL`,
        [idUser],
    );
    const rows = result as RowDataPacket[];
    const average = Number(rows[0]?.average) || 0;
    const count = Number(rows[0]?.count) || 0;
    await db.query('UPDATE users SET average_published_song_rating = ?, number_of_ratings_received = ? WHERE idUser = ?', [
        average,
        count,
        idUser,
    ]);
    return { average, count };
}
