import { randomUUID } from 'node:crypto';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { AddPerson } from '../src/modules/access/application/use-cases/add-person';
import { CreateFarm } from '../src/modules/access/application/use-cases/create-farm';
import { Database } from '../src/platform/database';
import { truncateAll } from './helpers/db';
import { createMemoryLogger } from './helpers/memory-logger';
import { insertMember } from './helpers/records';

describe('farms and people (integration)', () => {
  const database = new Database(
    process.env.DATABASE_URL ?? '',
    createMemoryLogger('silent').logger,
  );
  const createFarm = new CreateFarm(database);
  const addPerson = new AddPerson(database);

  beforeEach(() => truncateAll(database));
  afterAll(() => database.close());

  async function farms() {
    const { rows } = await database.query('SELECT id, name FROM farms ORDER BY name');
    return rows;
  }

  async function membersOf(farmId: string) {
    const { rows } = await database.query(
      `SELECT users.id, users.name FROM memberships JOIN users ON users.id = user_id
        WHERE farm_id = $1`,
      [farmId],
    );
    return rows;
  }

  it('creates a farm with its name, without the spaces around it', async () => {
    const result = await createFarm.execute({ name: ' Boa Vista ' });

    expect(result).toEqual({ ok: true, farmId: expect.any(String) as string });
    expect(await farms()).toEqual([{ id: result.ok && result.farmId, name: 'Boa Vista' }]);
  });

  it('refuses a farm with a blank name', async () => {
    const result = await createFarm.execute({ name: '  ' });

    expect(result).toEqual({ ok: false, error: 'BLANK_NAME' });
    expect(await farms()).toEqual([]);
  });

  it('adds a person to the farm and to no other', async () => {
    const { farmId } = await insertMember(database);
    const other = await insertMember(database);

    const result = await addPerson.execute({ farmId, name: ' João ' });

    expect(result).toEqual({ ok: true, userId: expect.any(String) as string });
    expect(await membersOf(farmId)).toContainEqual({
      id: result.ok && result.userId,
      name: 'João',
    });
    expect(await membersOf(other.farmId)).toEqual([{ id: other.userId, name: 'Maria' }]);
  });

  it.each([
    ['an unknown farm', { farmId: randomUUID(), name: 'João' }, 'FARM_NOT_FOUND'],
    ['a blank name', { farmId: randomUUID(), name: '\t ' }, 'BLANK_NAME'],
  ])('refuses %s and saves no person', async (_case, input, error) => {
    const result = await addPerson.execute(input);

    expect(result).toEqual({ ok: false, error });
    const { rowCount } = await database.query('SELECT id FROM users');
    expect(rowCount).toBe(0);
  });
});
