import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import { db } from '../db';
import { RowDataPacket } from 'mysql2';
import jwt from 'jsonwebtoken';
import { sendActivationMail, sendPasswordResetMail } from '../utils/mailer';
import { getAppUrl } from '../utils/appUrl';
import { validateEmail, validatePassword, validateUsername } from '../utils/validation';
import { hasRole } from '../middleware/authorize';
import { recalculateUserStats } from '../utils/userStats';

export const getCurrentUser = async (req: Request, res: Response) => {
    if (!req.user) {
        return res.status(401).json({ error: 'Unauthorized' });
    }
    try {
        const [rows] = await db.query(
            'SELECT idUser, username, email, isActivated, created_at, average_published_song_rating, number_of_ratings_received FROM users WHERE idUser = ?',
            [req.user.idUser],
        );
        const user = (rows as RowDataPacket[])[0];
        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }
        const roles = await getUserRoles(user.idUser);
        res.json({ user: { ...user, roles } });
    } catch (err) {
        res.status(500).json({ error: 'Internal server error' });
    }
};

export const getUserRoles = async (idUser: string): Promise<string[]> => {
    const [rows] = await db.query(
        `SELECT r.name FROM users_roles ur
         JOIN roles r ON ur.idRole = r.idRole
         WHERE ur.idUser = ?`,
        [idUser],
    );
    return (rows as { name: string }[]).map((r) => r.name);
};

async function getTokenTypeIdByName(name: string): Promise<string | null> {
    const [rows] = await db.query('SELECT idTokenType FROM tokens_types WHERE name = ?', [name]);
    const row = (rows as RowDataPacket[])[0];
    return row ? row.idTokenType : null;
}

export const registerUser = async (req: Request, res: Response): Promise<void> => {
    const validationError =
        validateUsername(req.body.username) || validateEmail(req.body.email) || validatePassword(req.body.password);
    if (validationError) {
        res.status(400).json({ error: validationError });
        return;
    }
    const username = String(req.body.username).trim();
    const email = String(req.body.email).trim().toLowerCase();
    const password = String(req.body.password);

    const [existing] = await db.query('SELECT idUser FROM users WHERE username = ? LIMIT 1', [username]);
    if ((existing as RowDataPacket[]).length > 0) {
        res.status(400).json({ error: 'Taki nick już istnieje' });
        return;
    }

    const [existingEmail] = await db.query('SELECT idUser FROM users WHERE email = ? LIMIT 1', [email]);
    if ((existingEmail as RowDataPacket[]).length > 0) {
        res.status(400).json({ error: 'Konto z tym adresem email już istnieje' });
        return;
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const idUser = uuidv4();
    const activationToken = uuidv4();
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24h

    // Użytkownik, token aktywacyjny i rola zapisują się razem albo wcale.
    const conn = await db.getConnection();
    try {
        await conn.beginTransaction();
        await conn.query(
            `INSERT INTO users (
                idUser, username, password_hash, email, isActivated,
                average_published_song_rating, number_of_ratings_received
            ) VALUES (?, ?, ?, ?, 0, 0, 0)`,
            [idUser, username, hashedPassword, email],
        );

        const idTokenType = await getTokenTypeIdByName('activation');
        await conn.query('INSERT INTO tokens (idToken, idUser, idTokenType, token, expires_at) VALUES (?, ?, ?, ?, ?)', [
            uuidv4(),
            idUser,
            idTokenType,
            activationToken,
            expiresAt,
        ]);

        const [roleRows] = await conn.query('SELECT idRole FROM roles WHERE name = ?', ['user']);
        const userRole = (roleRows as RowDataPacket[])[0];
        if (userRole) {
            await conn.query(
                'INSERT INTO users_roles (idUserRole, idUser, idRole, assigned_at, assigned_by) VALUES (?, ?, ?, NOW(), NULL)',
                [uuidv4(), idUser, userRole.idRole],
            );
        }
        await conn.commit();
    } catch (err: any) {
        await conn.rollback();
        if (err.code === 'ER_DUP_ENTRY' && err.message.includes('unique_email')) {
            res.status(400).json({ error: 'Konto z tym adresem email już istnieje' });
            return;
        }
        if (err.code === 'ER_DUP_ENTRY' && err.message.includes('username')) {
            res.status(400).json({ error: 'Taki nick już istnieje' });
            return;
        }
        throw err;
    } finally {
        conn.release();
    }

    try {
        await sendActivationMail(email, `${getAppUrl()}/activate?token=${activationToken}`);
    } catch (err) {
        console.error('Błąd wysyłki maila aktywacyjnego:', err);
    }

    res.status(201).json({
        message: 'Rejestracja udana. Sprawdź email i aktywuj konto.',
        idUser,
    });
};

// POST z frontendu (/activate?token=...) zwraca JSON.
// GET zostaje dla linków z maili wysłanych przed zmianą: przekierowuje na stronę logowania.
export const activateUser = async (req: Request, res: Response) => {
    const token = req.body?.token || req.query.token;
    const isLinkFromMail = req.method === 'GET';
    const fail = (error: string) =>
        isLinkFromMail
            ? res.redirect(`${getAppUrl()}/login?activation=error`)
            : res.status(400).json({ error });

    if (!token || typeof token !== 'string') return fail('Brak tokena');

    const idTokenType = await getTokenTypeIdByName('activation');
    const [rows] = await db.query('SELECT * FROM tokens WHERE token = ? AND idTokenType = ?', [token, idTokenType]);
    const tokenRow = (rows as RowDataPacket[])[0];

    if (!tokenRow) return fail('Nieprawidłowy link aktywacyjny');
    if (tokenRow.used) return fail('Ten link aktywacyjny został już użyty');
    if (new Date(tokenRow.expires_at) < new Date()) return fail('Link aktywacyjny wygasł');

    await db.query('UPDATE users SET isActivated = 1 WHERE idUser = ?', [tokenRow.idUser]);
    await db.query('UPDATE tokens SET used = TRUE WHERE idToken = ?', [tokenRow.idToken]);

    if (isLinkFromMail) return res.redirect(`${getAppUrl()}/login?activation=ok`);
    return res.json({ message: 'Konto zostało aktywowane. Możesz się zalogować.' });
};

export const loginUser = async (req: Request, res: Response): Promise<void> => {
    const { username, password } = req.body;
    if (typeof username !== 'string' || typeof password !== 'string' || !username || !password) {
        res.status(400).json({ error: 'Podaj login i hasło' });
        return;
    }

    try {
        const [rows] = await db.query(
            'SELECT idUser, username, email, isActivated, created_at, average_published_song_rating, number_of_ratings_received, password_hash FROM users WHERE username = ? OR email = ?',
            [username, username],
        );
        const user = (rows as RowDataPacket[])[0];

        if (!user) {
            res.status(400).json({ error: 'Invalid credentials' });
            return;
        }

        if (!user.isActivated) {
            res.status(403).json({ error: 'Konto nieaktywne, sprawdź email.' });
            return;
        }

        const storedHash = user.password_hash.trim();
        const match = await bcrypt.compare(password, storedHash);

        if (!match) {
            res.status(400).json({ error: 'Invalid credentials' });
            return;
        }

        const roles = await getUserRoles(user.idUser);

        const token = jwt.sign(
            {
                idUser: user.idUser,
                username: user.username,
            },
            process.env.JWT_SECRET!,
            { expiresIn: '24h' },
        );

        const isProd = (process.env.NODE_ENV || 'development') === 'production';
        res.cookie('token', token, {
            httpOnly: true,
            secure: isProd,
            sameSite: isProd ? 'none' : 'lax',
            maxAge: 24 * 60 * 60 * 1000,
        });

        const { password_hash: _passwordHash, ...publicUser } = user;
        res.json({ message: 'Login successful', user: { ...publicUser, roles } });
    } catch (error) {
        res.status(500).json({ error: 'Internal server error' });
    }
};

export const logoutUser = async (req: Request, res: Response): Promise<void> => {
    res.clearCookie('token', {
        httpOnly: true,
        secure: true,
        sameSite: 'strict',
    });
    res.json({ message: 'Logout successful' });
};

export const updatePassword = async (req: Request, res: Response) => {
    if (!req.user) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
    }

    const userId = req.user.idUser;
    const { oldPassword, newPassword } = req.body;

    if (typeof oldPassword !== 'string' || !oldPassword) {
        res.status(400).json({ error: 'Podaj obecne hasło' });
        return;
    }
    const passwordError = validatePassword(newPassword);
    if (passwordError) {
        res.status(400).json({ error: passwordError });
        return;
    }

    const [rows] = await db.query('SELECT idUser, password_hash FROM users WHERE idUser = ?', [userId]);
    const user = (rows as RowDataPacket[])[0];

    if (!user) {
        res.status(404).json({ error: 'User not found' });
        return;
    }

    const isMatch = await bcrypt.compare(oldPassword, user.password_hash);
    if (!isMatch) {
        res.status(400).json({ error: 'Stare hasło jest nieprawidłowe' });
        return;
    }

    const hashed = await bcrypt.hash(newPassword, 10);

    await db.query('UPDATE users SET password_hash = ? WHERE idUser = ?', [hashed, userId]);

    res.json({ message: 'Password updated successfully' });
};

export const getAllUsers = async (req: Request, res: Response) => {
    if (!req.user) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
    }

    const [rows] = await db.query(
        'SELECT idUser, username, email, isActivated, created_at, average_published_song_rating, number_of_ratings_received FROM users',
    );
    const users = rows as RowDataPacket[];

    const [rolesRows] = await db.query(`
        SELECT ur.idUser, r.name as roleName
        FROM users_roles ur
        JOIN roles r ON ur.idRole = r.idRole
    `);
    const rolesMap: Record<string, string[]> = {};
    (rolesRows as { idUser: string; roleName: string }[]).forEach(({ idUser, roleName }) => {
        if (!rolesMap[idUser]) rolesMap[idUser] = [];
        rolesMap[idUser].push(roleName);
    });

    const usersWithRoles = users.map((u) => ({
        ...u,
        roles: rolesMap[u.idUser] || [],
    }));

    res.json(usersWithRoles);
};

export const getUserById = async (req: Request, res: Response) => {
    if (!req.user) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
    }

    const { id } = req.params;
    const [rows] = await db.query(
        'SELECT idUser, username, email, isActivated, created_at, average_published_song_rating, number_of_ratings_received FROM users WHERE idUser = ?',
        [id],
    );
    const user = (rows as RowDataPacket[])[0];

    if (!user) {
        res.status(404).json({ error: 'User not found' });
        return;
    }

    const [rolesRows] = await db.query(
        `SELECT r.name FROM users_roles ur JOIN roles r ON ur.idRole = r.idRole WHERE ur.idUser = ?`,
        [id],
    );
    const roles = (rolesRows as { name: string }[]).map((r) => r.name);
    const canSeePrivate = req.user.idUser === id || hasRole(req.user, 'admin');
    if (!canSeePrivate) {
        res.json({
            idUser: user.idUser,
            username: user.username,
            created_at: user.created_at,
            average_published_song_rating: user.average_published_song_rating,
            number_of_ratings_received: user.number_of_ratings_received,
            roles,
        });
        return;
    }
    res.json({ ...user, roles });
};

export const updateUserStats = async (req: Request, res: Response) => {
    if (!req.user) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
    }

    const { id } = req.params;
    const { average, count } = await recalculateUserStats(id);
    res.json({ message: 'User stats updated', average, count });
};

export const updateAllUsersStats = async (req: Request, res: Response) => {
    if (!req.user) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
    }

    const [rows] = await db.query(`
        SELECT s.idUser, r.rating
        FROM songs s
        JOIN ratings r ON s.idSong = r.idSong
    `);

    const ratings = rows as { idUser: string; rating: number }[];
    const userMap: Record<string, { total: number; count: number }> = {};

    for (const r of ratings) {
        if (!userMap[r.idUser]) userMap[r.idUser] = { total: 0, count: 0 };
        userMap[r.idUser].total += r.rating;
        userMap[r.idUser].count += 1;
    }

    const updates = Object.entries(userMap).map(([idUser, { total, count }]) =>
        db.query(
            'UPDATE users SET average_published_song_rating = ?, number_of_ratings_received = ? WHERE idUser = ?',
            [total / count, count, idUser],
        ),
    );

    await Promise.all(updates);
    res.json({ message: 'All users stats updated' });
};

export const updateUserFavourites = async (req: Request, res: Response) => {
    const userId = req.params.id;
    const { favourites } = req.body;

    if (!Array.isArray(favourites)) {
        res.status(400).json({ error: 'Brak poprawnej listy favourites' });
        return;
    }

    const conn = await db.getConnection();
    try {
        await conn.beginTransaction();

        await conn.query('DELETE FROM favourites WHERE idUser = ?', [userId]);

        if (favourites.length > 0) {
            const values = favourites.map((idSong: string) => [uuidv4(), userId, idSong]);
            await conn.query('INSERT INTO favourites (idFavourite, idUser, idSong) VALUES ?', [values]);
        }

        await conn.commit();
        res.status(200).json({ success: true });
    } catch (err) {
        await conn.rollback();
        res.status(500).json({ error: 'Błąd aktualizacji ulubionych' });
    } finally {
        conn.release();
    }
};

export const deleteUser = async (req: Request, res: Response) => {
    const { id } = req.params;
    if (id === req.user?.idUser) {
        res.status(400).json({ error: 'Nie możesz usunąć własnego konta administratora' });
        return;
    }
    try {
        const [result]: any = await db.query('DELETE FROM users WHERE idUser = ?', [id]);
        if (result.affectedRows === 0) {
            res.status(404).json({ error: 'User not found' });
            return;
        }
        res.json({ message: 'User deleted successfully' });
    } catch (err) {
        console.error('Błąd podczas usuwania użytkownika:', err);
        res.status(500).json({ error: 'Błąd serwera' });
    }
};

export const updateUserRole = async (req: Request, res: Response) => {
    const { id } = req.params;
    const { role } = req.body; // role: 'admin' | 'moderator' | 'user'

    if (!['admin', 'moderator', 'user'].includes(role)) {
        return res.status(400).json({ error: 'Nieprawidłowa rola' });
    }
    if (id === req.user?.idUser) {
        return res.status(400).json({ error: 'Nie możesz zmienić własnej roli' });
    }
    const [userRows] = await db.query('SELECT idUser FROM users WHERE idUser = ?', [id]);
    if (!(userRows as RowDataPacket[]).length) {
        return res.status(404).json({ error: 'User not found' });
    }

    const [roleRows] = await db.query('SELECT idRole FROM roles WHERE name = ?', [role]);
    const roleRow = (roleRows as RowDataPacket[])[0];
    if (!roleRow) {
        return res.status(400).json({ error: 'Nieprawidłowa rola' });
    }

    // Usunięcie starej roli i nadanie nowej w jednej transakcji: użytkownik nie zostanie bez roli.
    const conn = await db.getConnection();
    try {
        await conn.beginTransaction();
        await conn.query('DELETE FROM users_roles WHERE idUser = ?', [id]);
        await conn.query(
            'INSERT INTO users_roles (idUserRole, idUser, idRole, assigned_at, assigned_by) VALUES (?, ?, ?, NOW(), ?)',
            [uuidv4(), id, roleRow.idRole, req.user?.idUser || null],
        );
        await conn.commit();
    } catch (err) {
        await conn.rollback();
        throw err;
    } finally {
        conn.release();
    }

    return res.json({ message: 'User role updated successfully' });
};

export const getUserFavourites = async (req: Request, res: Response) => {
    const userId = req.params.id;
    try {
        const [rows] = await db.query('SELECT idSong FROM favourites WHERE idUser = ?', [userId]);
        const favourites = (rows as { idSong: string }[]).map((row) => row.idSong);
        res.json(favourites);
    } catch (err) {
        res.status(500).json({ error: 'Błąd pobierania favourites' });
    }
};

export const getUserReportedSongs = async (req: Request, res: Response) => {
    const userId = req.params.id;
    if (!userId) {
        return res.status(400).json({ error: 'userId required' });
    }
    try {
        const [rows] = await db.query('SELECT idSong FROM reported_songs WHERE reported_by = ?', [userId]);
        const reportedSongs = (rows as { idSong: string }[]).map((row) => row.idSong);
        return res.status(200).json(reportedSongs);
    } catch (err) {
        console.error('Błąd pobierania reportedSongs:', err);
        return res.status(500).json({ error: 'Błąd pobierania reportedSongs' });
    }
};

export const updateUserReportedSongs = async (req: Request, res: Response) => {
    const userId = req.params.id;
    const { reportedSongs } = req.body;
    if (!Array.isArray(reportedSongs)) {
        res.status(400).json({ error: 'Brak poprawnej listy reportedSongs' });
        return;
    }
    const conn = await db.getConnection();
    try {
        await conn.beginTransaction();
        await conn.query('DELETE FROM reported_songs WHERE reported_by = ?', [userId]);
        if (reportedSongs.length > 0) {
            const values = reportedSongs.map((idSong: string) => [uuidv4(), idSong, userId]);
            await conn.query('INSERT INTO reported_songs (idReportedSong, idSong, reported_by) VALUES ?', [values]);
        }
        await conn.commit();
        res.status(200).json({ success: true });
    } catch (err) {
        await conn.rollback();
        res.status(500).json({ error: 'Błąd aktualizacji reportedSongs' });
    } finally {
        conn.release();
    }
};

export const requestPasswordReset = async (req: Request, res: Response) => {
    const genericMessage = { message: 'Jeśli konto istnieje, wysłano link do resetu hasła.' };
    if (validateEmail(req.body.email)) {
        return res.status(400).json({ error: 'Podaj poprawny adres e-mail' });
    }
    const email = String(req.body.email).trim().toLowerCase();

    const [rows] = await db.query('SELECT idUser, email FROM users WHERE email = ?', [email]);
    const user = (rows as RowDataPacket[])[0];
    if (!user) {
        return res.json(genericMessage);
    }

    const resetToken = uuidv4();
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1h
    const idTokenType = await getTokenTypeIdByName('password_reset');
    await db.query('INSERT INTO tokens (idToken, idUser, idTokenType, token, expires_at) VALUES (?, ?, ?, ?, ?)', [
        uuidv4(),
        user.idUser,
        idTokenType,
        resetToken,
        expiresAt,
    ]);

    try {
        await sendPasswordResetMail(user.email, `${getAppUrl()}/reset-password?token=${resetToken}`);
    } catch (err) {
        console.error('Błąd wysyłki maila z resetem hasła:', err);
        return res.status(502).json({ error: 'Nie udało się wysłać maila. Spróbuj ponownie później.' });
    }
    return res.json(genericMessage);
};

export const resetPassword = async (req: Request, res: Response) => {
    const token = req.body?.token || req.query.token;
    const newPassword = req.body?.newPassword;

    if (!token || typeof token !== 'string') return res.status(400).json({ error: 'Brak tokena' });
    const passwordError = validatePassword(newPassword);
    if (passwordError) return res.status(400).json({ error: passwordError });

    const idTokenType = await getTokenTypeIdByName('password_reset');
    const [rows] = await db.query('SELECT * FROM tokens WHERE token = ? AND idTokenType = ?', [token, idTokenType]);
    const tokenRow = (rows as RowDataPacket[])[0];

    if (!tokenRow) return res.status(400).json({ error: 'Nieprawidłowy token resetu hasła' });
    if (tokenRow.used) return res.status(400).json({ error: 'Token został już użyty' });
    if (new Date(tokenRow.expires_at) < new Date()) return res.status(400).json({ error: 'Token wygasł' });

    const hashed = await bcrypt.hash(newPassword, 10);
    await db.query('UPDATE users SET password_hash = ? WHERE idUser = ?', [hashed, tokenRow.idUser]);
    // Po resecie unieważniamy wszystkie tokeny resetu tego użytkownika, nie tylko użyty.
    await db.query('UPDATE tokens SET used = TRUE WHERE idUser = ? AND idTokenType = ?', [
        tokenRow.idUser,
        idTokenType,
    ]);

    return res.json({ message: 'Hasło zostało zresetowane pomyślnie' });
};

