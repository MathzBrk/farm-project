import { domainConfig } from '@family-herd/eslint-config/architecture';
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
  domainConfig({ root: import.meta.dirname }),
);
