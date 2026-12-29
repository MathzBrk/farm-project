import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import prettier from 'eslint-config-prettier/flat';
import { createTypeScriptImportResolver } from 'eslint-import-resolver-typescript';
import { createNodeResolver, importX } from 'eslint-plugin-import-x';
import simpleImportSort from 'eslint-plugin-simple-import-sort';
import { configs as tsConfigs } from 'typescript-eslint';

import { familyHerd } from './plugin.js';

/**
 * Shared base config. Consumers must set
 * `languageOptions.parserOptions.tsconfigRootDir` to their own directory.
 */
export default defineConfig(
  globalIgnores(['**/dist/', '**/coverage/', '**/.turbo/', '**/.wrangler/']),
  js.configs.recommended,
  tsConfigs.strictTypeChecked,
  tsConfigs.stylisticTypeChecked,
  importX.flatConfigs.recommended,
  importX.flatConfigs.typescript,
  {
    languageOptions: {
      parserOptions: { projectService: true },
    },
    settings: {
      'import-x/resolver-next': [createTypeScriptImportResolver(), createNodeResolver()],
    },
    plugins: { 'simple-import-sort': simpleImportSort, 'family-herd': familyHerd },
    rules: {
      'no-console': 'error',
      'simple-import-sort/imports': 'error',
      'simple-import-sort/exports': 'error',
      'import-x/order': 'off',
      'import-x/no-cycle': 'error',
      'import-x/no-duplicates': 'error',
      // ARCH-08 size limits, through family-herd re-exports that prefix the rule id.
      'max-params': 'off',
      '@typescript-eslint/max-params': 'off',
      'family-herd/max-lines': ['error', { max: 500, skipBlankLines: true, skipComments: true }],
      'family-herd/max-lines-per-function': [
        'error',
        { max: 80, skipBlankLines: true, skipComments: true },
      ],
      'family-herd/complexity': ['error', 10],
      'family-herd/max-depth': ['error', 3],
      'family-herd/max-params': ['error', { max: 4 }],
    },
  },
  {
    // A describe block is one long callback by design.
    files: ['**/*.test.{ts,tsx}'],
    rules: { 'family-herd/max-lines-per-function': 'off' },
  },
  {
    files: ['**/*.{js,mjs,cjs}'],
    extends: [tsConfigs.disableTypeChecked],
  },
  prettier,
);
