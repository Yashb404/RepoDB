import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // Same-origin in dev too: the browser calls /api, Vite forwards to Express.
    proxy: { '/api': 'http://localhost:3000' },
  },
});
