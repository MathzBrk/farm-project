import { defineConfig } from 'vitest/config';

// Root tests: repo scripts, shared packages and Claude Code hooks. Apps have their own configs.
export default defineConfig({
  test: {
    // Mock implementations and queued *Once values never leak between tests
    mockReset: true,
    // The ESLint and commitlint tests start slowly when turbo runs every task on a busy machine.
    testTimeout: 30_000,
    include: ['scripts/**/*.test.ts', 'packages/*/test/**/*.test.ts', '.claude/hooks/**/*.test.ts'],
  },
});
