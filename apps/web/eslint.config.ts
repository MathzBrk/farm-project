import { ErrorCode } from '@family-herd/contracts/errors';
import react from '@family-herd/eslint-config/react';
import { defineConfig } from 'eslint/config';

const errorCodes = Object.values(ErrorCode).join('|');

export default defineConfig(
  react,
  {
    languageOptions: {
      // tsconfig.json references tsconfig.app.json (src, test) and tsconfig.node.json (config files)
      parserOptions: { tsconfigRootDir: import.meta.dirname },
    },
  },
  {
    // A hand-typed code compiles even after the API renames it; ErrorCode does not.
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: `Literal[value=/^(${errorCodes})$/]`,
          message:
            'Use ErrorCode from @family-herd/contracts/errors instead of the string literal.',
        },
      ],
    },
  },
);
