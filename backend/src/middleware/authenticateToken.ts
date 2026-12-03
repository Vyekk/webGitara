import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { RowDataPacket } from 'mysql2';
import { db } from '../db';
import { AuthUser } from '../types/types';

type TokenPayload = { idUser: string; tv: number };

const verifyToken = (token: string): TokenPayload | null => {
    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET!);
        if (typeof decoded === 'object' && decoded !== null && typeof decoded.idUser === 'string') {
            return { idUser: decoded.idUser, tv: typeof decoded.tv === 'number' ? decoded.tv : 0 };
        }
        return null;
    } catch {
        return null;
    }
};

// Role pobieramy z bazy przy każdym żądaniu, a nie z tokena:
// zmiana roli albo usunięcie konta działa od razu, a nie dopiero po wygaśnięciu tokena.
// Sesja jest ważna tylko, gdy jej numer wersji zgadza się z bazą (zmiana hasła podbija token_version).
const loadAuthUser = async ({ idUser, tv }: TokenPayload): Promise<AuthUser | null> => {
    const [result] = await db.query(
        `SELECT u.idUser, u.username, u.isActivated, u.token_version, r.name AS roleName
         FROM users u
         LEFT JOIN users_roles ur ON ur.idUser = u.idUser
         LEFT JOIN roles r ON r.idRole = ur.idRole
         WHERE u.idUser = ?`,
        [idUser],
    );
    const rows = result as RowDataPacket[];
    if (!rows.length || !rows[0].isActivated || Number(rows[0].token_version) !== tv) return null;
    return {
        idUser: rows[0].idUser,
        username: rows[0].username,
        roles: rows.map((r: RowDataPacket) => r.roleName as string).filter(Boolean),
    };
};

export async function authenticateToken(req: Request, res: Response, next: NextFunction) {
    const token = req.cookies?.token;
    if (!token) {
        res.status(401).json({ error: 'Token not provided' });
        return;
    }

    const payload = verifyToken(token);
    if (!payload) {
        res.status(403).json({ error: 'Invalid token' });
        return;
    }

    try {
        const user = await loadAuthUser(payload);
        if (!user) {
            res.status(401).json({ error: 'Sesja wygasła, zaloguj się ponownie' });
            return;
        }
        req.user = user;
        next();
    } catch (err) {
        next(err);
    }
}

// Dla tras publicznych: jeśli użytkownik jest zalogowany, ustawia req.user, w przeciwnym razie przepuszcza dalej.
export async function optionalAuth(req: Request, _res: Response, next: NextFunction) {
    const token = req.cookies?.token;
    const payload = token ? verifyToken(token) : null;
    if (!payload) {
        next();
        return;
    }
    try {
        const user = await loadAuthUser(payload);
        if (user) req.user = user;
        next();
    } catch (err) {
        next(err);
    }
}
