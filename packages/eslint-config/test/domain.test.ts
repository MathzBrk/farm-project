import { afterAll, describe, expect, it } from 'vitest';

import { domainConfig } from '../architecture.js';
import base from '../base.js';
import { archMessages, lintAt, lintWithConfigFile, makeTree } from './helpers.ts';

const FILE = 'packages/domain/src/herd/fixture.ts';
const TEST_FILE = 'packages/domain/src/herd/fixture.test.ts';

async function lintDomain(code: string, root = '/virtual', file = FILE) {
  return lintAt(
    code,
    file,
    [...base, ...domainConfig({ root })],
    root === '/virtual' ? undefined : root,
  );
}

describe('ARCH-01 domain imports', () => {
  it.each([
    ["import { z } from 'zod';", 'an npm package'],
    ["import { readFileSync } from 'node:fs';", 'a node: module'],
    ["import { ErrorCode } from '@family-herd/contracts/errors';", 'a workspace package'],
    ["import { it } from 'vitest';", 'vitest outside a test'],
  ])('rejects %s (%s)', async (statement) => {
    const messages = await lintDomain(`${statement}\nexport const x = 1;\n`);

    expect(archMessages(messages, 'family-herd/no-restricted-imports', 'ARCH-01')).toHaveLength(1);
  });

  it('allows vitest in a test file', async () => {
    const messages = await lintDomain("export { it } from 'vitest';\n", '/virtual', TEST_FILE);

    expect(messages.filter((m) => m.message.startsWith('[ARCH-0'))).toEqual([]);
  });

  it.each(["import { z } from 'zod';", "import { x } from 'vitest/config';"])(
    'rejects %s in a test file',
    async (statement) => {
      const code = `${statement}\nexport const x = 1;\n`;
      const messages = await lintDomain(code, '/virtual', TEST_FILE);

      expect(archMessages(messages, 'family-herd/no-restricted-imports', 'ARCH-01')).toHaveLength(
        1,
      );
    },
  );

  describe('relative imports (real files, because zones only see resolved imports)', () => {
    const { root, remove } = makeTree({
      'packages/domain/src/herd/calving.ts': 'export const days = 283;\n',
      'packages/contracts/src/x.ts': 'export const x = 1;\n',
    });

    afterAll(remove);

    it('allows a relative import inside the package', async () => {
      const messages = await lintDomain("export { days } from './calving.ts';\n", root);

      expect(messages.filter((m) => m.ruleId === 'family-herd/no-restricted-paths')).toEqual([]);
      expect(messages.filter((m) => m.ruleId === 'family-herd/no-restricted-imports')).toEqual([]);
    });

    it('rejects a relative import that escapes the package', async () => {
      const messages = await lintDomain("export { x } from '../../../contracts/src/x.ts';\n", root);

      expect(archMessages(messages, 'family-herd/no-restricted-paths', 'ARCH-01')).toHaveLength(1);
    });
  });
});

describe('ARCH-02 domain purity', () => {
  it.each([
    ['export class Cow {}', 'no-restricted-syntax'],
    ['export const f = function () { return this; };', 'no-restricted-syntax'],
    ["export const f = () => { throw new Error('x'); };", 'no-restricted-syntax'],
    ['export const now = new Date();', 'no-restricted-syntax'],
    ['export const now = Date.now();', 'no-restricted-syntax'],
    ['export const r = Math.random();', 'no-restricted-syntax'],
    ['export const env = process.env;', 'family-herd/no-restricted-globals'],
    ['export const w = globalThis.window;', 'family-herd/no-restricted-globals'],
    ['export const id = crypto.randomUUID();', 'family-herd/no-restricted-globals'],
    ['export const t = performance.now();', 'family-herd/no-restricted-globals'],
    ['export const today = Date();', 'no-restricted-syntax'],
    ['export const now = new globalThis.Date();', 'family-herd/no-restricted-globals'],
    ['export const r = globalThis.Math.random();', 'family-herd/no-restricted-globals'],
  ])('rejects %s', async (code, rule) => {
    expect(archMessages(await lintDomain(`${code}\n`), rule, 'ARCH-02').length).toBeGreaterThan(0);
  });

  it('applies to test files too', async () => {
    const messages = await lintDomain('export const now = Date.now();\n', '/virtual', TEST_FILE);

    expect(archMessages(messages, 'no-restricted-syntax', 'ARCH-02')).toHaveLength(1);
  });

  it.each([
    "export const load = () => import('zod');",
    "export type Schema = import('zod').ZodType;",
  ])('rejects an import inside the code (ARCH-01): %s', async (code) => {
    const messages = await lintDomain(`${code}\n`);

    expect(archMessages(messages, 'no-restricted-syntax', 'ARCH-01')).toHaveLength(1);
  });

  it.each([
    ['export type Cow = { name: string };', 0],
    ['export interface Cow { name: string }', 1],
  ])('describes data with types, not interfaces: %s', async (code, errors) => {
    const messages = await lintDomain(`${code}\n`);

    expect(
      messages.filter((m) => m.ruleId === '@typescript-eslint/consistent-type-definitions'),
    ).toHaveLength(errors);
  });

  it('allows a date built from an input', async () => {
    const messages = await lintDomain('export const at = (ms: number) => new Date(ms);\n');

    expect(messages.filter((m) => m.message.startsWith('[ARCH-0'))).toEqual([]);
  });

  it('still fires through the real root eslint.config.js', async () => {
    const messages = await lintWithConfigFile('export class Cow {}\n', FILE, 'eslint.config.js');

    expect(archMessages(messages, 'no-restricted-syntax', 'ARCH-02')).toHaveLength(1);
  });
});
