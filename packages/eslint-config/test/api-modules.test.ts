import { join } from 'node:path';

import { afterAll, describe, expect, it } from 'vitest';

import { apiConfig } from '../architecture.js';
import node from '../node.js';
import { archMessages, lintAt, makeTree } from './helpers.ts';

const EXPORT = 'export const x = 1;\n';
const PATHS = 'family-herd/no-restricted-paths';

describe('ARCH-04 module isolation', () => {
  const { root, remove } = makeTree({
    'apps/api/src/modules/a/a.module.ts': EXPORT,
    'apps/api/src/modules/a/application/use-cases/x.ts': EXPORT,
    'apps/api/src/modules/b/b.module.ts': EXPORT,
  });
  const api = join(root, 'apps', 'api');
  const lint = (code: string, file: string) =>
    lintAt(code, file, [...node, ...apiConfig({ root: api })], api);

  afterAll(remove);

  it('rejects module b importing the internals of module a', async () => {
    const messages = await lint(
      "export { x } from '../a/application/use-cases/x.ts';\n",
      'src/modules/b/b.module.ts',
    );

    expect(archMessages(messages, PATHS, 'ARCH-04')).toHaveLength(1);
  });

  it('rejects routes.ts importing the internals of a module', async () => {
    const messages = await lint(
      "export { x } from './modules/a/application/use-cases/x.ts';\n",
      'src/routes.ts',
    );

    expect(archMessages(messages, PATHS, 'ARCH-04')).toHaveLength(1);
  });

  it('allows importing a module through its module file', async () => {
    const messages = await lint(
      "export { x } from '../a/a.module.ts';\n",
      'src/modules/b/b.module.ts',
    );

    expect(messages.filter((m) => m.ruleId === PATHS)).toEqual([]);
  });

  it('allows a module to import its own files', async () => {
    const messages = await lint(
      "export { x } from './application/use-cases/x.ts';\n",
      'src/modules/a/a.module.ts',
    );

    expect(messages.filter((m) => m.ruleId === PATHS)).toEqual([]);
  });
});

describe('without modules', () => {
  const { root, remove } = makeTree({ 'apps/api/src/app.ts': EXPORT });
  const api = join(root, 'apps', 'api');

  afterAll(remove);

  it('builds no module zones and lints cleanly', async () => {
    const config = apiConfig({ root: api });
    const messages = await lintAt(EXPORT, 'src/app.ts', [...node, ...config], api);

    expect(JSON.stringify(config)).not.toContain('ARCH-04');
    expect(messages.filter((m) => m.ruleId === PATHS)).toEqual([]);
  });
});
