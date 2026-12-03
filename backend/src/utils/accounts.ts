import { RowDataPacket } from 'mysql2';
import { db } from '../db';
import { recalculateUserStats } from './userStats';

// Czy usunięcie tego konta zostawiłoby aplikację bez żadnego administratora.
export async function isLastAdmin(idUser: string): Promise<boolean> {
    const [rows] = await db.query(
        `SELECT ur.idUser FROM users_roles ur JOIN roles r ON r.idRole = ur.idRole WHERE r.name = 'admin'`,
    );
    const admins = (rows as RowDataPacket[]).map((r) => r.idUser as string);
    return admins.length === 1 && admins[0] === idUser;
}

// Usuwa konto razem z utworami, komentarzami i ocenami (klucze obce ON DELETE CASCADE).
// Oceny wystawione przez usuwaną osobę znikają, więc przeliczamy statystyki autorów, których oceniała.
export async function deleteUserAccount(idUser: string): Promise<boolean> {
    const [authorRows] = await db.query(
        `SELECT DISTINCT s.idUser FROM ratings r JOIN songs s ON s.idSong = r.idSong
         WHERE r.idUser = ? AND s.idUser <> ?`,
        [idUser, idUser],
    );
    const [result] = await db.query('DELETE FROM users WHERE idUser = ?', [idUser]);
    if ((result as { affectedRows: number }).affectedRows === 0) return false;

    for (const row of authorRows as RowDataPacket[]) {
        await recalculateUserStats(row.idUser);
    }
    return true;
}
