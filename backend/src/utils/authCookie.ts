import { CookieOptions } from 'express';

// Te same opcje przy ustawianiu i usuwaniu ciasteczka. Przy innych opcjach przeglądarka
// nie usuwała go przy wylogowaniu (na localhost bez https wylogowanie nie działało).
// COOKIE_SAMESITE: 'lax' gdy frontend i API są pod tą samą domeną (bezpieczniej),
// 'none' gdy frontend jest na innej domenie niż API. Domyślnie: produkcja 'none', development 'lax'.
const SAME_SITE_VALUES = ['lax', 'strict', 'none'] as const;
type SameSite = (typeof SAME_SITE_VALUES)[number];

export const getAuthCookieOptions = (): CookieOptions => {
    const isProd = (process.env.NODE_ENV || 'development') === 'production';
    const configured = (process.env.COOKIE_SAMESITE || '').toLowerCase() as SameSite;
    const sameSite: SameSite = SAME_SITE_VALUES.includes(configured) ? configured : isProd ? 'none' : 'lax';
    return {
        httpOnly: true,
        // SameSite=None działa w przeglądarkach tylko z Secure (https)
        secure: isProd || sameSite === 'none',
        sameSite,
        path: '/',
    };
};

export const AUTH_COOKIE_MAX_AGE = 24 * 60 * 60 * 1000;
