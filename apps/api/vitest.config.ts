import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Mock implementations and queued *Once values never leak between tests
    mockReset: true,
    coverage: {
      provider: 'v8',
      thresholds: { lines: 80 },
      // Files no test imports still count, because `include` lists every source file.
      include: ['src/**/*.ts'],
      exclude: [
        'src/**/*.test.ts',
        // Exercised by test/main.integration.test.ts in a child process, which coverage cannot instrument
        'src/main.ts',
        // Runs only inside the Workers runtime: test/worker.integration.test.ts
        'src/worker.ts',
      ],
    },
    projects: [
      {
        test: {
          name: 'unit',
          // test/setup holds pure helpers whose tests need no database.
          include: ['src/**/*.test.ts', 'test/setup/*.test.ts'],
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
