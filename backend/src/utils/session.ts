import { Response } from 'express';
import jwt from 'jsonwebtoken';
import { AUTH_COOKIE_MAX_AGE, getAuthCookieOptions } from './authCookie';

export type SessionUser = { idUser: string; username: string; token_version: number };

// Ustawia ciasteczko sesji. `tv` (token_version) pozwala unieważnić wszystkie sesje użytkownika
// jednym UPDATE-em, np. po zmianie albo resecie hasła.
export const issueSession = (res: Response, user: SessionUser) => {
    const token = jwt.sign(
        { idUser: user.idUser, username: user.username, tv: user.token_version ?? 0 },
        process.env.JWT_SECRET!,
        { expiresIn: '24h' },
    );
    res.cookie('token', token, { ...getAuthCookieOptions(), maxAge: AUTH_COOKIE_MAX_AGE });
};
