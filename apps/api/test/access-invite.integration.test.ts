import { createHash, randomBytes, randomUUID } from 'node:crypto';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { Invite } from '../src/modules/access/application/use-cases/invite';
import { Database } from '../src/platform/database';
import { truncateAll } from './helpers/db';
import { createMemoryLogger } from './helpers/memory-logger';
import { insertMember, insertRow, type Member } from './helpers/records';

const APP_URL = 'https://app.test';
const sha256 = (text: string) => createHash('sha256').update(text).digest();

describe('Invite (integration)', () => {
  const database = new Database(
    process.env.DATABASE_URL ?? '',
    createMemoryLogger('silent').logger,
  );
  const invite = new Invite(database, APP_URL);

  beforeEach(() => truncateAll(database));
  afterAll(() => database.close());

  async function insertInvitation({ farmId, userId }: Member): Promise<string> {
    const id = randomUUID();
    await insertRow(database, 'invitations', {
      id,
      farm_id: farmId,
      user_id: userId,
      link_hash: randomBytes(32),
      code_hash: randomBytes(32),
      expires_at: new Date('2100-01-01'),
    });
    return id;
  }

  async function invitationIds(): Promise<string[]> {
    const { rows } = await database.query<{ id: string }>('SELECT id FROM invitations');
    return rows.map((row) => row.id);
  }

  it('gives a link and a code to a member', async () => {
    const member = await insertMember(database);

    const result = await invite.execute(member);

    expect(result).toEqual({
      ok: true,
      link: expect.stringMatching(/^https:\/\/app\.test\/entrar#[\w-]{43}$/) as string,
      code: expect.stringMatching(/^[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/) as string,
    });
  });

  it('saves only hashes, valid for 7 days', async () => {
    const member = await insertMember(database);

    const result = await invite.execute(member);

    if (!result.ok) throw new Error(result.error);
    const { rows } = await database.query(
      `SELECT farm_id, user_id, link_hash, code_hash, link_used_at, code_used_at,
              expires_at - created_at = interval '7 days' AS lasts_a_week
         FROM invitations`,
    );
    expect(rows).toEqual([
      {
        farm_id: member.farmId,
        user_id: member.userId,
        link_hash: sha256(result.link.split('#')[1] ?? ''),
        code_hash: sha256(result.code.replace('-', '')),
        link_used_at: null,
        code_used_at: null,
        lasts_a_week: true,
      },
    ]);
  });

  it('cancels the earlier invitations of the person, and only theirs', async () => {
    const member = await insertMember(database);
    const other = await insertMember(database);
    await insertRow(database, 'memberships', { farm_id: other.farmId, user_id: member.userId });
    const earlier = await insertInvitation(member);
    const ofAnotherPerson = await insertInvitation(other);
    const onAnotherFarm = await insertInvitation({ farmId: other.farmId, userId: member.userId });

    await invite.execute(member);

    const ids = await invitationIds();
    expect(ids).toHaveLength(3);
    expect(ids).toEqual(expect.arrayContaining([ofAnotherPerson, onAnotherFarm]));
    expect(ids).not.toContain(earlier);
  });

  it('leaves one invitation when two are created at the same time', async () => {
    const member = await insertMember(database);
    // Two connections already open: otherwise one invitation ends while the other connects.
    await Promise.all([
      database.query('SELECT pg_sleep(0.1)'),
      database.query('SELECT pg_sleep(0.1)'),
    ]);

    await Promise.all([invite.execute(member), invite.execute(member)]);

    expect(await invitationIds()).toHaveLength(1);
  });

  it('keeps the phones already signed in', async () => {
    const member = await insertMember(database);
    const session = randomUUID();
    await insertRow(database, 'sessions', {
      id: session,
      farm_id: member.farmId,
      user_id: member.userId,
      token_hash: randomBytes(32),
    });

    await invite.execute(member);

    const { rows } = await database.query('SELECT id FROM sessions');
    expect(rows).toEqual([{ id: session }]);
  });

  it('refuses someone who is a member of another farm only', async () => {
    const { farmId } = await insertMember(database);
    const { userId } = await insertMember(database);

    const result = await invite.execute({ farmId, userId });

    expect(result).toEqual({ ok: false, error: 'NOT_A_MEMBER' });
    expect(await invitationIds()).toEqual([]);
  });
});
