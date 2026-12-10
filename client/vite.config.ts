import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // PGlite loads its own .wasm and data files by URL; Vite's dependency pre-bundling
  // would rewrite those paths, so it is excluded. Workers are ES modules.
  optimizeDeps: { exclude: ['@electric-sql/pglite'] },
  worker: { format: 'es' },
  server: {
    // Same-origin in dev too: the browser calls /api, Vite forwards to Express.
    proxy: { '/api': 'http://localhost:3000' },
  },
});
