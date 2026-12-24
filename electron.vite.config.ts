import { resolve } from 'node:path';
import { defineConfig } from 'electron-vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';

export default defineConfig({
    main: {
        build: {
            rollupOptions: {
                output: { format: 'es', entryFileNames: 'index.js' },
            },
        },
    },
    preload: {
        build: {
            externalizeDeps: false,
            rollupOptions: {
                output: {
                    format: 'cjs',
                    entryFileNames: 'index.cjs',
                    codeSplitting: false,
                },
            },
        },
    },
    renderer: {
        build: { minify: true },
        resolve: { alias: { '@': resolve('src/renderer/src') } },
        plugins: [
            react(),
            tailwind(),
            {
                name: 'development-csp',
                apply: 'serve',
                transformIndexHtml(html) {
                    return html
                        .replace(
                            "script-src 'self'",
                            "script-src 'self' 'unsafe-inline'"
                        )
                        .replace(
                            "connect-src 'self'",
                            "connect-src 'self' ws: wss:"
                        );
                },
            },
        ],
    },
});
