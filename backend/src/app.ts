import './env';
import express, { NextFunction, Request, Response } from 'express';
import cors from 'cors';
import path from 'path';
import { db, ensureSchema } from './db';
import cron from 'node-cron';
import cookieParser from 'cookie-parser';
import { securityHeaders } from './middleware/securityHeaders';

declare const PhusionPassenger: undefined | { configure: (opts: { autoInstall: boolean }) => void };

const USE_PASSENGER = (process.env.USE_PASSENGER || 'false').toLowerCase() === 'true';
if (USE_PASSENGER && typeof PhusionPassenger !== 'undefined') {
    PhusionPassenger.configure({ autoInstall: false });
}

import userRoutes from './routes/users';
import songsRoutes from './routes/songs';

const app = express();
app.disable('x-powered-by');
app.use(securityHeaders);

const corsOrigins = (process.env.CORS_ORIGIN || 'http://localhost:3000,http://127.0.0.1:3000')
    .split(',')
    .map((o) => o.trim().replace(/\/$/, ''))
    .filter(Boolean);

app.use(
    cors({
        origin: (origin, callback) => {
            const normalized = origin ? origin.replace(/\/$/, '') : '';
            if (!normalized) return callback(null, true);
            if (corsOrigins.includes(normalized)) return callback(null, true);
            console.warn(`[CORS] Blocked origin: ${normalized}. Allowed: ${corsOrigins.join(', ')}`);
            return callback(Object.assign(new Error('Not allowed by CORS'), { status: 403 }));
        },
        credentials: true,
    }),
);
// Długie tabulatury (do 20 tys. kroków) zajmują kilka MB JSON-a.
app.use(express.json({ limit: '10mb' }));
app.use(cookieParser());

app.use('/api/users', userRoutes);
app.use('/api/songs', songsRoutes);

// Nieznane adresy API zwracają JSON 404, a nie stronę index.html.
app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Not found' });
});

app.use(express.static(path.join(__dirname, 'public')));

(async () => {
    try {
        await db.query('SELECT 1');
        console.log('✅ Połączono z bazą danych!');
    } catch (err) {
        console.error('❌ Błąd połączenia z bazą danych:', err);
    }
})();

// Utwory leżą w koszu TRASH_RETENTION_DAYS dni (domyślnie 30), licząc od usunięcia (updated_at).
const TRASH_RETENTION_DAYS = Math.max(0, Number(process.env.TRASH_RETENTION_DAYS ?? 30) || 0);

cron.schedule('0 */2 * * *', async () => {
    try {
        const [result]: any = await db.query(
            'DELETE FROM songs WHERE deleted_by_idUser IS NOT NULL AND updated_at < NOW() - INTERVAL ? DAY',
            [TRASH_RETENTION_DAYS],
        );
        if (result?.affectedRows) {
            console.log(`Kosz: trwale usunięto ${result.affectedRows} utw. starszych niż ${TRASH_RETENTION_DAYS} dni.`);
        }
    } catch (err) {
        console.error('Błąd podczas czyszczenia utworów z kosza:', err);
    }
});

// Raz dziennie: konta nieaktywowane dłużej niż UNACTIVATED_ACCOUNT_DAYS dni (domyślnie 7)
// oraz zużyte albo wygasłe tokeny (aktywacja, reset hasła, zmiana e-maila) starsze niż tydzień.
const UNACTIVATED_ACCOUNT_DAYS = Math.max(1, Number(process.env.UNACTIVATED_ACCOUNT_DAYS ?? 7) || 7);

cron.schedule('15 3 * * *', async () => {
    try {
        const [users]: any = await db.query(
            'DELETE FROM users WHERE isActivated = 0 AND created_at < NOW() - INTERVAL ? DAY',
            [UNACTIVATED_ACCOUNT_DAYS],
        );
        const [tokens]: any = await db.query(
            'DELETE FROM tokens WHERE (used = TRUE OR expires_at < NOW()) AND created_at < NOW() - INTERVAL 7 DAY',
        );
        console.log(`Sprzątanie: ${users?.affectedRows || 0} nieaktywnych kont, ${tokens?.affectedRows || 0} tokenów.`);
    } catch (err) {
        console.error('Błąd podczas sprzątania kont i tokenów:', err);
    }
});

app.get('*', (_req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Wspólna obsługa błędów: zamiast wysypać serwer, zwraca 500 (albo status z błędu) i zapisuje szczegóły w logu.
app.use((err: Error & { status?: number }, req: Request, res: Response, next: NextFunction) => {
    const status = err.status && err.status >= 400 && err.status < 600 ? err.status : 500;
    if (status >= 500) {
        console.error(`[${req.method} ${req.originalUrl}]`, err);
    }
    if (res.headersSent) {
        next(err);
        return;
    }
    res.status(status).json({ error: status >= 500 ? 'Błąd serwera, spróbuj ponownie później.' : err.message });
});

ensureSchema().catch((err) => console.error('Nie udało się sprawdzić struktury bazy:', err));

process.on('unhandledRejection', (reason) => {
    console.error('Nieobsłużony błąd (unhandledRejection):', reason);
});

if (USE_PASSENGER && typeof PhusionPassenger !== 'undefined') {
    app.listen('passenger');
    console.log('Server is running under Phusion Passenger');
} else {
    const PORT = Number(process.env.PORT) || 5000;
    app.listen(PORT, () => {
        console.log(`Server is running on port ${PORT}`);
    });
}
export default app;
