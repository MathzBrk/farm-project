import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    // Mock implementations and queued *Once values never leak between tests
    mockReset: true,
    coverage: {
      provider: 'v8',
      thresholds: { lines: 100, branches: 100 },
      // Files no test imports still count, because `include` lists every source file.
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.test.ts', 'src/**/*.fixture.ts'],
    },
  },
});
