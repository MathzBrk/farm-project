import { defineConfig } from 'vitest/config';

// Root tests: repo scripts, shared packages and Claude Code hooks. Apps have their own configs.
export default defineConfig({
  test: {
    include: ['scripts/**/*.test.ts', 'packages/*/test/**/*.test.ts', '.claude/hooks/**/*.test.ts'],
  },
});
