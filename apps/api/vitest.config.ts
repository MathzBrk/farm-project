import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    coverage: {
      provider: 'v8',
      // Files no test imports still count, because `include` lists every source file.
      thresholds: { lines: 80 },
      include: ['src/**/*.ts'],
      exclude: [
        'src/**/*.test.ts',
        'src/generated/**',
        // Exercised by test/main.integration.test.ts in a child process, which coverage cannot instrument
        'src/main.ts',
      ],
    },
    projects: [
      {
        test: {
          name: 'unit',
          include: ['src/**/*.test.ts'],
        },
      },
      {
        test: {
          name: 'integration',
          include: ['test/**/*.integration.test.ts'],
          setupFiles: ['test/setup/load-env.ts'],
          globalSetup: ['test/setup/global-setup.ts'],
          // Integration tests share the app_test database, so files run one at a time.
          fileParallelism: false,
        },
      },
    ],
  },
});
