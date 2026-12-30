import { createHash } from 'node:crypto';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { SetUpFarm } from '../src/modules/access/application/use-cases/set-up-farm';
import { Database } from '../src/platform/database';
import { truncateAll } from './helpers/db';
import { createMemoryLogger } from './helpers/memory-logger';
import { insertMember } from './helpers/records';

const sha256 = (text: string) => createHash('sha256').update(text).digest();

describe('SetUpFarm (integration)', () => {
  const database = new Database(
    process.env.DATABASE_URL ?? '',
    createMemoryLogger('silent').logger,
  );
  const setUpFarm = new SetUpFarm(database, 'https://app.test');

  beforeEach(() => truncateAll(database));
  afterAll(() => database.close());

  async function names(): Promise<string[]> {
    const { rows } = await database.query<{ name: string }>(
      'SELECT name FROM farms UNION ALL SELECT name FROM users ORDER BY name',
    );
    return rows.map((row) => row.name);
  }

  it('creates the farm and its people, without the spaces around the names', async () => {
    const other = await insertMember(database);

    const result = await setUpFarm.execute({ name: ' Boa Vista ', people: [' João ', 'Ana'] });

    if (!result.ok) throw new Error(result.error);
    const { rows } = await database.query(
      `SELECT farms.name AS farm, users.id AS "userId", users.name
         FROM memberships
         JOIN farms ON farms.id = farm_id
         JOIN users ON users.id = user_id
        WHERE farm_id <> $1
        ORDER BY users.name`,
      [other.farmId],
    );
    const [joao, ana] = result.people;
    expect(rows).toEqual([
      { farm: 'Boa Vista', userId: ana?.userId, name: 'Ana' },
      { farm: 'Boa Vista', userId: joao?.userId, name: 'João' },
    ]);
  });

  it('gives each person an invitation of their own', async () => {
    const result = await setUpFarm.execute({ name: 'Boa Vista', people: ['João', 'Ana'] });

    if (!result.ok) throw new Error(result.error);
    const { rows } = await database.query(
      'SELECT farm_id, user_id, link_hash, code_hash FROM invitations',
    );
    const expected = result.people.map(({ userId, link, code }) => ({
      farm_id: result.farmId,
      user_id: userId,
      link_hash: sha256(link.split('#')[1] ?? ''),
      code_hash: sha256(code.replace('-', '')),
    }));
    expect(rows).toHaveLength(2);
    expect(rows).toEqual(expect.arrayContaining(expected));
  });

  it('refuses a name that a farm already has, in any case, and saves nothing', async () => {
    await insertMember(database);

    const result = await setUpFarm.execute({ name: 'FAZENDA', people: ['João'] });

    expect(result).toEqual({ ok: false, error: 'FARM_EXISTS' });
    expect(await names()).toEqual(['Fazenda', 'Maria']);
  });

  it.each([
    ['farm', { name: ' ', people: ['João'] }],
    ['person', { name: 'Boa Vista', people: ['João', ' '] }],
  ])('refuses a blank name of a %s and saves nothing', async (_case, input) => {
    const result = await setUpFarm.execute(input);

    expect(result).toEqual({ ok: false, error: 'BLANK_NAME' });
    expect(await names()).toEqual([]);
  });

  it('saves nothing when one of the people cannot be saved', async () => {
    // PostgreSQL refuses this character in a text, after the farm and the first person are saved.
    const result = setUpFarm.execute({ name: 'Boa Vista', people: ['João', 'A\u0000na'] });

    await expect(result).rejects.toThrow('invalid byte sequence');
    expect(await names()).toEqual([]);
  });
});
