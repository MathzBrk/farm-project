import node from '@family-herd/eslint-config/node';
import { defineConfig } from 'eslint/config';

// Lints root files and shared packages. Each app has its own eslint.config.ts.
export default defineConfig(
  node,
  {
    languageOptions: {
      parserOptions: { tsconfigRootDir: import.meta.dirname },
    },
  },
  {
    // node:test's describe/it return promises the runner tracks itself
    files: ['scripts/**/*.test.ts', 'packages/*/src/**/*.test.ts'],
    rules: { '@typescript-eslint/no-floating-promises': 'off' },
  },
);
