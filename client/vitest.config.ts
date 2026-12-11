import { defineConfig } from 'vitest/config';

// Separate from vite.config.ts so tests skip the React and Tailwind plugins.
export default defineConfig({
  test: {
    include: ['test/**/*.test.{ts,tsx}'],
    globalSetup: './test/globalSetup.ts',
    testTimeout: 30_000, // each golden test boots a real Postgres
  },
});
