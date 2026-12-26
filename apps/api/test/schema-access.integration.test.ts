import { randomUUID } from 'node:crypto';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { Database } from '../src/platform/database';
import { truncateAll } from './helpers/db';
import { createMemoryLogger } from './helpers/memory-logger';
import { insertMember, insertRow, refusal } from './helpers/records';

describe('schema: farms, users and memberships (integration)', () => {
  const database = new Database(
    process.env.DATABASE_URL ?? '',
    createMemoryLogger('silent').logger,
  );

  beforeEach(() => truncateAll(database));
  afterAll(() => database.close());

  async function columnsOf(table: string): Promise<string[]> {
    const { rows } = await database.query<{ column_name: string }>(
      `SELECT column_name FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = $1 ORDER BY ordinal_position`,
      [table],
    );
    return rows.map((row) => row.column_name);
  }

  it('creates the three tables with the columns of the data model and no role', async () => {
    expect(await columnsOf('farms')).toEqual(['id', 'name', 'cover_photo_key', 'created_at']);
    expect(await columnsOf('users')).toEqual(['id', 'name', 'created_at']);
    expect(await columnsOf('memberships')).toEqual(['farm_id', 'user_id', 'created_at']);
  });

  it('fills created_at when a farm is saved', async () => {
    const id = randomUUID();
    await insertRow(database, 'farms', { id, name: 'Fazenda' });

    const { rows } = await database.query<{ created_at: Date }>(
      'SELECT created_at FROM farms WHERE id = $1',
      [id],
    );
    expect(rows[0]?.created_at).toBeInstanceOf(Date);
  });

  it('refuses a membership of a farm that does not exist', async () => {
    const { userId } = await insertMember(database);

    expect(
      await refusal(insertRow(database, 'memberships', { farm_id: randomUUID(), user_id: userId })),
    ).toBe('memberships_farm_id_fkey');
  });

  it('refuses a membership of a user that does not exist', async () => {
    const { farmId } = await insertMember(database);

    expect(
      await refusal(insertRow(database, 'memberships', { farm_id: farmId, user_id: randomUUID() })),
    ).toBe('memberships_user_id_fkey');
  });

  it('refuses the same user twice on the same farm', async () => {
    const { farmId, userId } = await insertMember(database);

    expect(
      await refusal(insertRow(database, 'memberships', { farm_id: farmId, user_id: userId })),
    ).toBe('memberships_pkey');
  });

  it('accepts the same user on two farms', async () => {
    const { userId } = await insertMember(database);
    const otherFarm = randomUUID();
    await insertRow(database, 'farms', { id: otherFarm, name: 'Sítio' });

    await insertRow(database, 'memberships', { farm_id: otherFarm, user_id: userId });

    const { rows } = await database.query<{ count: string }>(
      'SELECT count(*) FROM memberships WHERE user_id = $1',
      [userId],
    );
    expect(rows[0]?.count).toBe('2');
  });
});
