import { describe, expect, it } from 'vitest';

import { apiConfig } from '../architecture.js';
import node from '../node.js';
import { archMessages, lintAt } from './helpers.ts';

const RULE = 'family-herd/sql-farm-scope';
const USE_CASE = 'src/modules/herd/application/use-cases/register-calving.ts';
const ROOT = '/virtual/apps/api';

const lint = (code: string, file = USE_CASE) =>
  lintAt(code, file, [...node, ...apiConfig({ root: ROOT })], ROOT);

describe('ARCH-11 farm-scoped SQL', () => {
  it.each([
    ["const sql = 'SELECT * FROM animals WHERE id = $1';", 'a SELECT without farm_id'],
    ['const sql = `UPDATE animals SET name = $1 WHERE id = $2`;', 'an UPDATE without farm_id'],
    ["const sql = 'INSERT INTO animals (id) VALUES ($1)';", 'an INSERT without farm_id'],
    [
      'const sql = `-- remove every animal\nDELETE FROM animals`;',
      'a statement behind a leading comment',
    ],
    [
      "const sql = 'SELECT * FROM animals /* farm_id */ WHERE id = $1';",
      'farm_id only inside a comment',
    ],
  ])('rejects %s (%s)', async (statement) => {
    const messages = await lint(`${statement}\nexport { sql };\n`);

    expect(archMessages(messages, RULE, 'ARCH-11')).toHaveLength(1);
  });

  it('allows SQL that filters by farm_id', async () => {
    const messages = await lint(
      "export const sql = 'SELECT * FROM animals WHERE farm_id = $1 AND id = $2';\n",
    );

    expect(messages.filter((m) => m.ruleId === RULE)).toEqual([]);
  });

  it('does not read prose as SQL', async () => {
    const messages = await lint("export const note = 'Update the photo later';\n");

    expect(messages.filter((m) => m.ruleId === RULE)).toEqual([]);
  });

  it.each([
    ["const sql = 'SELECT name FROM farms WHERE id = $1';", 'farms'],
    ["const sql = 'INSERT INTO users (id, name) VALUES ($1, $2)';", 'users'],
  ])('allows %s, because the API allowlists %s', async (statement) => {
    const messages = await lint(`${statement}\nexport { sql };\n`);

    expect(messages.filter((m) => m.ruleId === RULE)).toEqual([]);
  });

  it('still rejects a table outside the API allowlist next to an allowlisted one', async () => {
    const messages = await lint(
      "export const sql = 'SELECT a.name FROM animals a JOIN users u ON u.id = a.registered_by';\n",
    );

    expect(archMessages(messages, RULE, 'ARCH-11')).toHaveLength(1);
  });

  it('allows an allowlisted table', async () => {
    const messages = await lintAt(
      "export const sql = 'SELECT * FROM farms WHERE id = $1';\n",
      USE_CASE,
      [
        ...node,
        {
          files: ['**/*.ts'],
          rules: { 'family-herd/sql-farm-scope': ['error', { allowTables: ['farms'] }] },
        },
      ],
      ROOT,
    );

    expect(messages.filter((m) => m.ruleId === RULE)).toEqual([]);
  });

  it.each([
    ['src/modules/herd/application/queries/find-animal.ts'],
    ['src/modules/herd/infrastructure/photo-storage.ts'],
    ['src/platform/database.ts'],
  ])('also checks %s', async (file) => {
    const messages = await lint("export const sql = 'SELECT * FROM animals';\n", file);

    expect(archMessages(messages, RULE, 'ARCH-11')).toHaveLength(1);
  });
});
