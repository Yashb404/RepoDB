import { defineConfig, devices } from '@playwright/test';

// End-to-end tests run against the production build (vite build + vite preview),
// because that is where Worker and WebAssembly loading can break.
export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  expect: { timeout: 30_000 }, // first Postgres boot downloads and compiles ~10 MB of WASM
  use: { baseURL: 'http://localhost:4173', trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'npx vite build && npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
