import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { CSP } from './csp.js';

const apiTarget = process.env.API_PROXY_TARGET ?? 'http://localhost:3000';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // PGlite loads its own .wasm and data files by URL; Vite's dependency pre-bundling
  // would rewrite those paths, so it is excluded. Workers are ES modules.
  optimizeDeps: { exclude: ['@electric-sql/pglite'] },
  worker: { format: 'es' },
  // Same-origin in dev and preview too: the browser calls /api, Vite forwards it to Express.
  // The E2E tests point preview at their own API with API_PROXY_TARGET.
  server: { proxy: { '/api': apiTarget } },
  preview: {
    proxy: { '/api': apiTarget },
    headers: { 'Content-Security-Policy': CSP },
  },
});
