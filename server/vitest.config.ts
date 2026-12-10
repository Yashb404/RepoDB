import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // The first run downloads a real mongod binary; give it time.
    hookTimeout: 120_000,
  },
});
