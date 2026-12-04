import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

const src = path.resolve(__dirname, 'src');
// Dokąd serwer deweloperski przekazuje zapytania /api (w Dockerze: http://backend:5000).
const apiProxyTarget = process.env.API_PROXY_TARGET || 'http://localhost:5000';

export default defineConfig({
    plugins: [react()],
    // Zostawiamy nazwy zmiennych z Create React App (REACT_APP_API_URL), żeby nie zmieniać plików .env.
    envPrefix: ['VITE_', 'REACT_APP_'],
    resolve: {
        // Importy względem src (np. 'components/Button/Button'), tak jak przy baseUrl w tsconfig.
        alias: [
            { find: /^(components|views|utils|services|context|hooks|assets|player)\//, replacement: `${src}/$1/` },
            { find: /^(config|types)$/, replacement: `${src}/$1` },
            { find: /^index\.scss$/, replacement: `${src}/index.scss` },
        ],
    },
    css: {
        preprocessorOptions: {
            // @use 'variables' w plikach .scss szuka w src
            scss: { loadPaths: [src] },
        },
    },
    server: {
        port: 3000,
        host: true,
        proxy: { '/api': apiProxyTarget },
        // W Dockerze na Windowsie zmiany plików nie docierają do kontenera jako zdarzenia,
        // więc sprawdzamy je cyklicznie (włączane zmienną WATCH_POLLING w docker-compose).
        watch: process.env.WATCH_POLLING === 'true' ? { usePolling: true, interval: 300 } : undefined,
    },
    preview: { port: 3000 },
    build: { outDir: 'build' },
});
