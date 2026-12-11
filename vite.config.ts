import { defineConfig } from 'vite';

// The Node server owns /api, /auth and the card URLs; in development Vite only
// serves the editor and forwards everything else to it, so the OAuth callback
// and session cookie work exactly as they do in production.
const backend = `http://127.0.0.1:${process.env.PORT ?? '3000'}`;

export default defineConfig({
  root: 'src/client',
  build: {
    outDir: '../../dist/client',
    emptyOutDir: true,
  },
  oxc: {
    jsx: { runtime: 'automatic', importSource: 'preact' },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': backend,
      '/auth': backend,
      '/c/': backend,
      '/healthz': backend,
    },
  },
});
