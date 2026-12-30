import { defineConfig, devices } from '@playwright/test';

const URL = 'http://localhost:4174';
const DEMO_URL = 'http://localhost:4176';
const SAMPLE = '--mode sample --outDir sample/dist';
const DEMO = '--mode demo --outDir demo/dist';
const phone = { viewport: { width: 390, height: 844 }, locale: 'pt-BR' };

// Runs the sample build: every screen, with the herd of the design and no server. The tests in
// `e2e-demo` run the site for visitors.
export default defineConfig({
  testDir: 'e2e',
  outputDir: 'test-results',
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: URL, trace: 'retain-on-failure' },
  projects: [
    { name: 'android', use: { ...devices['Pixel 7'], ...phone } },
    { name: 'iphone', use: { ...devices['iPhone 14'], ...phone } },
    {
      name: 'demo-android',
      testDir: 'e2e-demo',
      use: { ...devices['Pixel 7'], ...phone, baseURL: DEMO_URL },
    },
    {
      name: 'demo-iphone',
      testDir: 'e2e-demo',
      use: { ...devices['iPhone 14'], ...phone, baseURL: DEMO_URL },
    },
  ],
  // Vite refuses a second preview of the project, and the developer may have one open on a phone.
  webServer: [
    {
      command: `pnpm build ${SAMPLE} && pnpm preview ${SAMPLE} --port 4174 --strictPort --bypass-lock`,
      url: URL,
      reuseExistingServer: false,
    },
    {
      command: `pnpm build ${DEMO} && pnpm preview ${DEMO} --port 4176 --strictPort --bypass-lock`,
      url: DEMO_URL,
      reuseExistingServer: false,
    },
  ],
});
