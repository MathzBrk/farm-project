import { ErrorCode } from '@family-herd/contracts/errors';
import { webConfig } from '@family-herd/eslint-config/architecture';
import react from '@family-herd/eslint-config/react';
import { defineConfig } from 'eslint/config';

// webConfig owns the architecture rules here: no other object may set
// no-restricted-imports, no-restricted-paths or no-restricted-syntax.
export default defineConfig(
  react,
  {
    languageOptions: {
      // tsconfig.json references tsconfig.app.json (src, test) and tsconfig.node.json (config files)
      parserOptions: { tsconfigRootDir: import.meta.dirname },
    },
  },
  webConfig({ root: import.meta.dirname, errorCodes: Object.values(ErrorCode) }),
);
