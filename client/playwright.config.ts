import { defineConfig, devices } from '@playwright/test';

// End-to-end tests run against the production build (vite build + vite preview),
// because that is where Worker and WebAssembly loading can break. /api is proxied to a real API.
export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  expect: { timeout: 30_000 }, // first Postgres boot downloads and compiles ~10 MB of WASM
  use: {
    baseURL: 'http://localhost:4173',
    trace: 'retain-on-failure',
    storageState: {
      cookies: [],
      origins: [
        {
          origin: 'http://localhost:4173',
          localStorage: [{ name: 'repodb:welcome-seen:v1', value: '1' }],
        },
      ],
    },
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      // The real Express API on a real mongod, so the save/open/fork/delete tests use no mocks.
      command: 'node --import tsx ../server/test/e2e-server.ts', // no npx/tsx-CLI wrappers between the signal and stop()
      url: 'http://localhost:3100/api/health', // 200 only once MongoDB is connected
      env: { E2E_API_PORT: '3100' },
      reuseExistingServer: false, // always a fresh, empty database
      timeout: 120_000,
      // Default is SIGKILL, which skips e2e-server's stop() and leaves a ~200 MB mongod data dir in /tmp per run.
      gracefulShutdown: { signal: 'SIGTERM', timeout: 10_000 },
    },
    {
      command: 'npx vite build && npx vite preview --port 4173 --strictPort',
      url: 'http://localhost:4173',
      env: { API_PROXY_TARGET: 'http://localhost:3100' },
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
  ],
});
