// Ten moduł musi być importowany jako pierwszy (app.ts, db.ts):
// zmienne z .env muszą być wczytane, zanim powstanie pula połączeń z bazą.
import path from 'path';
import fs from 'fs';
import dotenv from 'dotenv';

const envName = process.env.NODE_ENV || 'development';
const candidates = [
    path.resolve(process.cwd(), `.env.${envName}`),
    path.resolve(process.cwd(), '.env'),
    path.resolve(__dirname, `../.env.${envName}`),
    path.resolve(__dirname, '../.env'),
    path.resolve(__dirname, `../../.env.${envName}`),
    path.resolve(__dirname, '../../.env'),
];

for (const p of candidates) {
    if (fs.existsSync(p)) {
        dotenv.config({ path: p });
        break;
    }
}

if (!process.env.JWT_SECRET) {
    throw new Error('Brak zmiennej JWT_SECRET w konfiguracji (.env).');
}
