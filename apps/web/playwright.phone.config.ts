import { defineConfig, devices } from '@playwright/test';

const API_PORT = process.env.PHONE_API_PORT ?? '4101';
const WEB_PORT = process.env.PHONE_WEB_PORT ?? '4175';
const STORAGE_PORT = process.env.PHONE_STORAGE_PORT ?? '4102';
const WEB_URL = `http://localhost:${WEB_PORT}`;
const API_URL = `http://127.0.0.1:${API_PORT}`;
const STORAGE_URL = `http://127.0.0.1:${STORAGE_PORT}`;
const phone = { viewport: { width: 390, height: 844 }, locale: 'pt-BR' };

// Runs the app of the family with the real API. `scripts/e2e-phone.ts` builds both and gives the
// address of the test database.
export default defineConfig({
  testDir: 'e2e-phone',
  outputDir: 'test-results/phone',
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI
    ? [['github'], ['html', { open: 'never', outputFolder: 'playwright-report/phone' }]]
    : 'list',
  use: { baseURL: WEB_URL, trace: 'retain-on-failure', actionTimeout: 10_000 },
  projects: [
    { name: 'android', use: { ...devices['Pixel 7'], ...phone } },
    {
      name: 'iphone',
      use: { ...devices['iPhone 14'], ...phone },
      // Playwright supports service workers only in Chromium: this is checked on a real iPhone.
      testIgnore: 'offline.spec.ts',
    },
  ],
  webServer: [
    {
      command: 'node e2e-phone/photo-storage.ts',
      env: { PORT: STORAGE_PORT, WEB_URL },
      url: STORAGE_URL,
      reuseExistingServer: false,
    },
    {
      command: 'node dist/main.js',
      cwd: '../api',
      env: {
        ...{ HOST: '127.0.0.1', PORT: API_PORT, NODE_ENV: 'development' },
        // Not Cloudflare: the storage above, which accepts any key.
        ...{ R2_ENDPOINT: STORAGE_URL, R2_BUCKET: 'photos' },
        ...{ R2_ACCESS_KEY_ID: 'test', R2_SECRET_ACCESS_KEY: 'test' },
      },
      url: `${API_URL}/healthz`,
      reuseExistingServer: false,
    },
    {
      command: `pnpm preview --port ${WEB_PORT} --strictPort --bypass-lock`,
      env: { API_PROXY_TARGET: API_URL },
      url: WEB_URL,
      reuseExistingServer: false,
    },
  ],
});
