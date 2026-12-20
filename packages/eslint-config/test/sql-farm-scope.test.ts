import { describe, expect, it } from 'vitest';

import { apiConfig } from '../architecture.js';
import node from '../node.js';
import { archMessages, lintAt } from './helpers.ts';

const RULE = 'family-herd/sql-farm-scope';
const ADAPTER = 'src/modules/herd/infrastructure/pg-animal-repository.ts';
const ROOT = '/virtual/apps/api';

const lint = (code: string, file = ADAPTER) =>
  lintAt(code, file, [...node, ...apiConfig({ root: ROOT })], ROOT);

const repository = (method: string) => `
type Db = { query(text: string, params: unknown[]): Promise<unknown> };
export class PgAnimalRepository {
  readonly #db: Db;
  constructor(db: Db) {
    this.#db = db;
  }
  ${method}
  #byId(id: string) {
    return id;
  }
}
`;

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

  it('allows an allowlisted table', async () => {
    const messages = await lintAt(
      "export const sql = 'SELECT * FROM farms WHERE id = $1';\n",
      ADAPTER,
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

  it('ignores SQL outside infrastructure', async () => {
    const messages = await lint(
      "export const sql = 'SELECT * FROM animals';\n",
      'src/modules/herd/application/use-cases/x.ts',
    );

    expect(messages.filter((m) => m.ruleId === RULE)).toEqual([]);
  });
});

describe('ARCH-11 repository methods', () => {
  it.each([
    ['findById(id: string) { return this.#byId(id); }'],
    ['findById = (id: string) => this.#byId(id);'],
  ])('rejects a public repository method without farmId first: %s', async (method) => {
    const messages = await lint(repository(method));

    expect(archMessages(messages, RULE, 'ARCH-11')).toHaveLength(1);
  });

  it.each([
    ['findById(farmId: string, id: string) { return this.#byId(farmId + id); }'],
    ['find({ farmId, id }: { farmId: string; id: string }) { return this.#byId(farmId + id); }'],
  ])('allows %s and private helpers', async (method) => {
    expect((await lint(repository(method))).filter((m) => m.ruleId === RULE)).toEqual([]);
  });
});
