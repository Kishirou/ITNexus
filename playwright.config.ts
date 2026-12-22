import { defineConfig, devices } from '@playwright/test';

// Browser tests: npm run build, then npm run e2e. They start their own server on port 8099 and EMPTY the database
// named by E2E_DB (default itnexus_e2e), which the MySQL user in server/.env must be able to use.
export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  timeout: 40_000,
  reporter: [['list']],
  webServer: [
    { command: 'node e2e/fakes.mjs', url: 'http://localhost:8091/sent', reuseExistingServer: false },
    { command: 'node e2e/start-server.mjs', url: 'http://localhost:8099/api/health', reuseExistingServer: false },
  ],
  use: {
    baseURL: 'http://localhost:8099', locale: 'id-ID', timezoneId: 'Asia/Jakarta', trace: 'retain-on-failure',
    ...(process.env.E2E_CHROME ? { launchOptions: { executablePath: process.env.E2E_CHROME } } : {}),
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
