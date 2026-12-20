import { defineConfig, mergeConfig } from 'vitest/config';

import viteConfig from './vite.config';

export default defineConfig((configEnv) =>
  mergeConfig(viteConfig(configEnv), {
    // Tests never read apps/web/.env*, so a developer's local values cannot change results.
    envDir: false,
    test: {
      environment: 'jsdom',
      include: ['src/**/*.test.{ts,tsx}'],
      setupFiles: ['test/setup.ts'],
      // Mock implementations and queued *Once values never leak between tests
      mockReset: true,
      coverage: {
        provider: 'v8',
        // Files no test imports still count, because `include` lists every source file.
        thresholds: { lines: 80 },
        include: ['src/**/*.{ts,tsx}'],
        exclude: ['src/**/*.test.{ts,tsx}', 'src/main.tsx'],
      },
    },
  }),
);
