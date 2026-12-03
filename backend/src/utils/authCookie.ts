import { CookieOptions } from 'express';

// Te same opcje przy ustawianiu i usuwaniu ciasteczka. Przy innych opcjach przeglądarka
// nie usuwała go przy wylogowaniu (na localhost bez https wylogowanie nie działało).
export const getAuthCookieOptions = (): CookieOptions => {
    const isProd = (process.env.NODE_ENV || 'development') === 'production';
    return {
        httpOnly: true,
        secure: isProd,
        sameSite: isProd ? 'none' : 'lax',
        path: '/',
    };
};

export const AUTH_COOKIE_MAX_AGE = 24 * 60 * 60 * 1000;
