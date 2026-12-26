import { defineConfig, devices } from '@playwright/test';

const URL = 'http://localhost:4174';
const phone = { viewport: { width: 390, height: 844 }, locale: 'pt-BR' };

// Runs the built app, the way the family uses it. The app needs no server: its data is a sample.
export default defineConfig({
  testDir: 'e2e',
  outputDir: 'test-results',
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: URL, trace: 'retain-on-failure' },
  projects: [
    { name: 'android', use: { ...devices['Pixel 7'], ...phone } },
    { name: 'iphone', use: { ...devices['iPhone 14'], ...phone } },
  ],
  webServer: {
    // Vite refuses a second preview of the project, and the developer may have one open on a phone.
    command: 'pnpm build && pnpm preview --port 4174 --strictPort --bypass-lock',
    url: URL,
    reuseExistingServer: false,
  },
});
