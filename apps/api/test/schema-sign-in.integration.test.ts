import { randomBytes, randomUUID } from 'node:crypto';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { Database } from '../src/platform/database';
import { truncateAll } from './helpers/db';
import { createMemoryLogger } from './helpers/memory-logger';
import { insertMember, insertRow, type Member } from './helpers/records';

function anInvitation({ farmId, userId }: Member) {
  return {
    id: randomUUID(),
    farm_id: farmId,
    user_id: userId,
    link_hash: randomBytes(32),
    code_hash: randomBytes(32),
    expires_at: new Date(),
  };
}

function aSession({ farmId, userId }: Member) {
  return { id: randomUUID(), farm_id: farmId, user_id: userId, token_hash: randomBytes(32) };
}

describe('schema: invitations and sessions (integration)', () => {
  const database = new Database(
    process.env.DATABASE_URL ?? '',
    createMemoryLogger('silent').logger,
  );

  beforeEach(() => truncateAll(database));
  afterAll(() => database.close());

  it.each([
    [
      'invitations',
      [
        'id',
        'farm_id',
        'user_id',
        'link_hash',
        'code_hash',
        'link_used_at',
        'code_used_at',
        'expires_at',
        'created_at',
      ],
    ],
    ['sessions', ['id', 'farm_id', 'user_id', 'token_hash', 'last_used_at', 'created_at']],
  ])('creates %s with no column for a readable secret', async (table, columns) => {
    const { rows } = await database.query<{ column_name: string }>(
      `SELECT column_name FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = $1 ORDER BY ordinal_position`,
      [table],
    );

    expect(rows.map((row) => row.column_name)).toEqual(columns);
  });

  it.each([
    ['link_hash', 'invitations_link_hash_key'],
    ['code_hash', 'invitations_code_hash_key'],
  ] as const)('refuses a repeated %s, even on another farm', async (column, constraint) => {
    const saved = anInvitation(await insertMember(database));
    await insertRow(database, 'invitations', saved);
    const repeated = {
      ...anInvitation(await insertMember(database)),
      [column]: saved[column],
    };

    const result = insertRow(database, 'invitations', repeated);

    await expect(result).rejects.toMatchObject({ constraint });
  });

  it('refuses a repeated session token, even on another farm', async () => {
    const saved = aSession(await insertMember(database));
    await insertRow(database, 'sessions', saved);
    const repeated = {
      ...aSession(await insertMember(database)),
      token_hash: saved.token_hash,
    };

    const result = insertRow(database, 'sessions', repeated);

    await expect(result).rejects.toMatchObject({ constraint: 'sessions_token_hash_key' });
  });

  it('refuses an invitation for a member of another farm', async () => {
    const { farmId } = await insertMember(database);
    const { userId } = await insertMember(database);

    const result = insertRow(database, 'invitations', anInvitation({ farmId, userId }));

    await expect(result).rejects.toMatchObject({ constraint: 'invitations_user_id_fkey' });
  });

  it('refuses a session for a member of another farm', async () => {
    const { farmId } = await insertMember(database);
    const { userId } = await insertMember(database);

    const result = insertRow(database, 'sessions', aSession({ farmId, userId }));

    await expect(result).rejects.toMatchObject({ constraint: 'sessions_user_id_fkey' });
  });
});
