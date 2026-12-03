// Adres frontendu używany w linkach w mailach (aktywacja konta, reset hasła).
// APP_URL ma pierwszeństwo; bez niego bierzemy pierwszy adres z CORS_ORIGIN.
export const getAppUrl = (): string => {
    const fromCors = (process.env.CORS_ORIGIN || '').split(',')[0];
    return (process.env.APP_URL || fromCors || 'http://localhost:3000').trim().replace(/\/$/, '');
};
