import { defineConfig } from 'vitest/config';

// One test run covers every workspace that has tests.
export default defineConfig({
  test: {
    projects: ['packages/contract', 'packages/scanner', 'server', 'client'],
  },
});
