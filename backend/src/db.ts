import './env';
import mysql from 'mysql2/promise';

export const db = mysql.createPool({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
});

// Uzupełnia strukturę bazy przy starcie, jeśli brakuje kolumn z nowszych wersji
// (to samo co backend/migrations, ale bez ręcznego uruchamiania na bazie lokalnej).
export async function ensureSchema(): Promise<void> {
    const [rows]: any = await db.query(
        "SELECT COUNT(*) AS n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'songs' AND COLUMN_NAME = 'is_private'",
    );
    if (Number(rows[0]?.n) === 0) {
        await db.query('ALTER TABLE songs ADD COLUMN is_private TINYINT(1) NOT NULL DEFAULT 0');
        console.log('Dodano kolumnę songs.is_private (prywatne utwory).');
    }
    const [tone]: any = await db.query(
        "SELECT COUNT(*) AS n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'songs' AND COLUMN_NAME = 'tone_type'",
    );
    if (Number(tone[0]?.n) === 0) {
        await db.query(
            "ALTER TABLE songs ADD COLUMN tone_type VARCHAR(16) NOT NULL DEFAULT 'clean', ADD COLUMN tone_gain TINYINT NOT NULL DEFAULT 50",
        );
        console.log('Dodano kolumny songs.tone_type i songs.tone_gain (brzmienie gitary).');
    }
}
