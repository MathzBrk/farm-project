import { describe, expect, it } from 'vitest';

import { apiConfig } from '../architecture.js';
import node from '../node.js';
import { archMessages, lintAt, lintWithConfigFile } from './helpers.ts';

const RULE = 'family-herd/sql-parameters';
const QUERY = 'src/modules/herd/application/queries/find-animal.ts';
const ROOT = '/virtual/apps/api';
const CONFIGS = [...node, ...apiConfig({ root: ROOT })];

describe('ARCH-15 SQL parameters', () => {
  it.each([
    [
      'an interpolated value',
      "export const sql = (name: string) => `SELECT id FROM animals WHERE farm_id = $1 AND name = '${name}'`;",
    ],
    [
      'interpolated columns',
      'export const sql = (columns: string) => `SELECT ${columns} FROM animals WHERE farm_id = $1`;',
    ],
    [
      'an interpolated table',
      'export const sql = (table: string) => `UPDATE ${table} SET name = $2 WHERE farm_id = $1`;',
    ],
    [
      'a concatenated value',
      "export const sql = (name: string) => 'SELECT id FROM animals WHERE farm_id = $1 AND name = ' + name;",
    ],
    [
      'a template inside a concatenation',
      "export const sql = (name: string) => 'SELECT id FROM animals WHERE farm_id = $1' + ` AND name = '${name}'`;",
    ],
    [
      'text added later',
      "export function sql(name: string) {\n  let text = 'SELECT id FROM animals WHERE farm_id = $1';\n  text += ` AND name = '${name}'`;\n  return text;\n}",
    ],
    [
      'a constant that holds a value',
      "export function sql(name: string) {\n  const filter = `name = '${name}'`;\n  return `SELECT id FROM animals WHERE farm_id = $1 AND ${filter}`;\n}",
    ],
    [
      'an imported constant, which lint cannot read',
      "import { COLUMNS } from './columns';\nexport const sql = `SELECT ${COLUMNS} FROM animals WHERE farm_id = $1`;",
    ],
    [
      'a variable that can change',
      "let order = 'name';\nexport const setOrder = (next: string) => {\n  order = next;\n};\nexport const sql = () => `SELECT id FROM animals WHERE farm_id = $1 ORDER BY ${order}`;",
    ],
    [
      'any statement given to query',
      'export const save = (tx: Tx, name: string) => tx.query(`SAVEPOINT ${name}`);',
    ],
  ])('rejects %s', async (_case, code) => {
    const messages = await lintAt(`${code}\n`, QUERY, CONFIGS, ROOT);

    expect(archMessages(messages, RULE, 'ARCH-15')).toHaveLength(1);
  });

  it.each([
    [
      'parameters',
      "export const find = (tx: Tx, id: string) =>\n  tx.query('SELECT id FROM animals WHERE farm_id = $1', [id]);",
    ],
    [
      'constants of the file with fixed text, also built from others',
      "const DAY = 'YYYY-MM-DD' as const;\nconst COLUMNS = `id, to_char(born_on, '${DAY}')`;\nexport const sql = `SELECT ${COLUMNS} FROM animals WHERE farm_id = $1`;",
    ],
    [
      'fixed text in several pieces',
      "export const sql = 'SELECT id FROM animals ' + 'WHERE farm_id = $1';",
    ],
    [
      'a choice between whole statements',
      "const FIND = { animal: 'SELECT id FROM animals WHERE farm_id = $1' } as const;\nexport const find = (tx: Tx, type: keyof typeof FIND) => tx.query(FIND[type]);",
    ],
    [
      'a value built in the parameters',
      "export const find = (tx: Tx, id: string) =>\n  tx.query('SELECT id FROM animals WHERE farm_id = $1 AND key = $2', [id, `${id}/photo`]);",
    ],
    [
      'text that is not SQL',
      'export const text = (name: string) => `Update the photo of ${name} later`;',
    ],
  ])('allows %s', async (_case, code) => {
    const messages = await lintAt(`${code}\n`, QUERY, CONFIGS, ROOT);

    expect(messages.filter((m) => m.ruleId === RULE)).toEqual([]);
  });

  it('is on in the real configuration of apps/api', async () => {
    const code =
      'export const sql = (id: string) => `DELETE FROM animals WHERE farm_id = ${id}`;\n';

    const messages = await lintWithConfigFile(
      code,
      `apps/api/${QUERY}`,
      'apps/api/eslint.config.ts',
    );

    expect(archMessages(messages, RULE, 'ARCH-15')).toHaveLength(1);
  });
});
