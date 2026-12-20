import { apiConfig } from '@family-herd/eslint-config/architecture';
import node from '@family-herd/eslint-config/node';
import { defineConfig } from 'eslint/config';

// apiConfig owns the architecture rules here: no other object may set
// no-restricted-imports, no-restricted-paths or no-restricted-syntax.
export default defineConfig(
  node,
  {
    languageOptions: {
      parserOptions: { tsconfigRootDir: import.meta.dirname },
    },
  },
  apiConfig({ root: import.meta.dirname }),
);
