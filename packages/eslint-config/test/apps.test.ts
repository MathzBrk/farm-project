import { join } from 'node:path';

import { afterAll, describe, expect, it } from 'vitest';

import { apiConfig, webConfig } from '../architecture.js';
import node from '../node.js';
import react from '../react.js';
import { archMessages, lintAt, lintWithConfigFile, makeTree } from './helpers.ts';

const EXPORT = 'export const x = 1;\n';
const PATHS = 'family-herd/no-restricted-paths';
const IMPORTS = 'family-herd/no-restricted-imports';

const { root, remove } = makeTree({
  'apps/api/src/app.ts': EXPORT,
  'apps/web/src/App.tsx': EXPORT,
});
const apiDir = join(root, 'apps', 'api');
const webDir = join(root, 'apps', 'web');

afterAll(remove);

const lintApi = (code: string, file = 'src/routes.ts') =>
  lintAt(code, file, [...node, ...apiConfig({ root: apiDir })], apiDir);
const lintWeb = (code: string, file = 'src/feature.ts') =>
  lintAt(code, file, [...react, ...webConfig({ root: webDir, errorCodes: ['NOT_FOUND'] })], webDir);

describe('ARCH-05 app isolation', () => {
  it('rejects the web app importing the API by path or by package name', async () => {
    const byPath = await lintWeb("export { x } from '../../api/src/app.ts';\n");
    const byName = await lintWeb("export { x } from '@family-herd/api';\n");

    expect(archMessages(byPath, PATHS, 'ARCH-05')).toHaveLength(1);
    expect(archMessages(byName, IMPORTS, 'ARCH-05')).toHaveLength(1);
  });

  it('rejects the API importing the web app by path or by package name', async () => {
    const byPath = await lintApi("export { x } from '../../web/src/App.tsx';\n");
    const byName = await lintApi("export { x } from '@family-herd/web/src/App';\n");

    expect(archMessages(byPath, PATHS, 'ARCH-05')).toHaveLength(1);
    expect(archMessages(byName, IMPORTS, 'ARCH-05')).toHaveLength(1);
  });

  it('allows both apps to import the contracts package', async () => {
    const code = "export { ErrorCode } from '@family-herd/contracts/errors';\n";
    const messages = [...(await lintApi(code)), ...(await lintWeb(code))];

    expect(messages.filter((m) => m.ruleId === PATHS || m.ruleId === IMPORTS)).toEqual([]);
  });
});

describe('web restrictions owned by webConfig', () => {
  it('rejects import.meta.env outside src/lib/env.ts and allows it there', async () => {
    const code = 'export const mode = import.meta.env.MODE;\n';
    const outside = await lintWeb(code);
    const inside = await lintWeb(code, 'src/lib/env.ts');

    expect(outside.filter((m) => m.message.startsWith('Read environment variables'))).toHaveLength(
      1,
    );
    expect(inside.filter((m) => m.ruleId === 'no-restricted-syntax')).toEqual([]);
  });

  it('rejects a hand-typed error code outside tests', async () => {
    const messages = await lintWeb("export const code = 'NOT_FOUND';\n");

    expect(messages.filter((m) => m.message.startsWith('Use ErrorCode'))).toHaveLength(1);
  });
});

describe('real config files (no rule silently overridden)', () => {
  it('apps/api: the ARCH-03 driver ban and the ARCH-05 web ban fire in one run', async () => {
    const messages = await lintWithConfigFile(
      "import pg from 'pg';\nimport { App } from '@family-herd/web';\nexport const a = [pg, App];\n",
      'apps/api/src/routes.ts',
      'apps/api/eslint.config.ts',
    );

    expect(archMessages(messages, IMPORTS, 'ARCH-03')).toHaveLength(1);
    expect(archMessages(messages, IMPORTS, 'ARCH-05')).toHaveLength(1);
  });

  it('apps/api: the ARCH-07 interface ban fires', async () => {
    const messages = await lintWithConfigFile(
      'export interface Deps { a: string }\n',
      'apps/api/src/app.ts',
      'apps/api/eslint.config.ts',
    );

    expect(archMessages(messages, 'no-restricted-syntax', 'ARCH-07')).toHaveLength(1);
  });

  it('apps/web: the env, error-code and ARCH-05 restrictions all fire', async () => {
    const messages = await lintWithConfigFile(
      "import { x } from '@family-herd/api';\nexport const a = [x, import.meta.env.MODE, 'NOT_FOUND'];\n",
      'apps/web/src/feature.ts',
      'apps/web/eslint.config.ts',
    );

    expect(archMessages(messages, IMPORTS, 'ARCH-05')).toHaveLength(1);
    expect(messages.filter((m) => m.message.startsWith('Read environment variables'))).toHaveLength(
      1,
    );
    expect(messages.filter((m) => m.message.startsWith('Use ErrorCode'))).toHaveLength(1);
  });
});
