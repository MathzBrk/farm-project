import { defineConfig, mergeConfig } from 'vitest/config';

import viteConfig from './vite.config.ts';

export default defineConfig((configEnv) =>
  mergeConfig(viteConfig(configEnv), {
    // import.meta.env never sees apps/web/.env*, so a developer's local values cannot change
    // results. (vite.config.ts still reads them for dev-server options, which tests do not use.)
    envDir: false,
    test: {
      environment: 'jsdom',
      include: ['src/**/*.test.{ts,tsx}'],
      setupFiles: ['test/setup.ts'],
      // Mock implementations, queued *Once values and vi.stubEnv values never leak between tests
      mockReset: true,
      unstubEnvs: true,
      unstubGlobals: true,
      coverage: {
        provider: 'v8',
        thresholds: { lines: 80 },
        // Files no test imports still count, because `include` lists every source file.
        include: ['src/**/*.{ts,tsx}'],
        exclude: ['src/**/*.test.{ts,tsx}', 'src/**/main.tsx'],
      },
    },
  }),
);
