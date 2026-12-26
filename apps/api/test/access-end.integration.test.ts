import express, { json } from 'express';
import { pinoHttp } from 'pino-http';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { cancelInvitations } from '../src/modules/access/application/queries/cancel-invitations';
import { CheckSession } from '../src/modules/access/application/use-cases/check-session';
import { EndAccess } from '../src/modules/access/application/use-cases/end-access';
import { Invite } from '../src/modules/access/application/use-cases/invite';
import { SignIn } from '../src/modules/access/application/use-cases/sign-in';
import { createRequireSession } from '../src/modules/access/http/require-session';
import { Database } from '../src/platform/database';
import { createErrorHandler } from '../src/platform/errors';
import { truncateAll } from './helpers/db';
import { createMemoryLogger } from './helpers/memory-logger';
import { insertAnimal, insertMember, insertRow, type Member } from './helpers/records';

describe('EndAccess (integration)', () => {
  const { logger } = createMemoryLogger('silent');
  const database = new Database(process.env.DATABASE_URL ?? '', logger);
  const invite = new Invite(database, 'https://app.test');
  const signIn = new SignIn(database);
  const endAccess = new EndAccess(database);

  beforeEach(() => truncateAll(database));
  afterAll(() => database.close());

  async function codeFor(member: Member): Promise<string> {
    const invited = await invite.execute(member);
    if (!invited.ok) throw new Error(invited.error);
    return invited.code.replace('-', '');
  }

  /** Signs a phone in and leaves the link of the invitation unused. */
  async function tokenFor(member: Member): Promise<string> {
    const signedIn = await signIn.execute({ code: await codeFor(member) });
    if (!signedIn) throw new Error('The code did not work');
    return signedIn.token;
  }

  async function accessesOf({ farmId, userId }: Member): Promise<unknown> {
    const { rows } = await database.query(
      `SELECT (SELECT count(*)::int FROM sessions WHERE farm_id = $1 AND user_id = $2) AS sessions,
              (SELECT count(*)::int FROM invitations WHERE farm_id = $1 AND user_id = $2) AS invitations`,
      [farmId, userId],
    );
    return rows[0];
  }

  it('makes the next request of the phone get 401', async () => {
    const member = await insertMember(database);
    const token = await tokenFor(member);
    const app = express();
    app.use(pinoHttp({ logger }), json());
    app.use(createRequireSession({ checkSession: new CheckSession(database) }));
    app.get('/herd', (_req, res) => res.json({}));
    app.use(createErrorHandler({ exposeDetails: false }));
    await request(app).get('/herd').set('Authorization', `Bearer ${token}`).expect(200);

    const result = await endAccess.execute(member);

    expect(result).toEqual({ ok: true });
    await request(app).get('/herd').set('Authorization', `Bearer ${token}`).expect(401);
  });

  it('ends every session and invitation of the person', async () => {
    const member = await insertMember(database);
    await tokenFor(member);
    await tokenFor(member);

    await endAccess.execute(member);

    expect(await accessesOf(member)).toEqual({ sessions: 0, invitations: 0 });
  });

  it('keeps the access of other people, and of the same person on another farm', async () => {
    const member = await insertMember(database);
    const other = await insertMember(database);
    const onOtherFarm = { farmId: other.farmId, userId: member.userId };
    const neighbour = { farmId: member.farmId, userId: other.userId };
    for (const { farmId, userId } of [onOtherFarm, neighbour]) {
      await insertRow(database, 'memberships', { farm_id: farmId, user_id: userId });
    }
    for (const someone of [member, onOtherFarm, neighbour]) await tokenFor(someone);

    await endAccess.execute(member);

    expect(await accessesOf(onOtherFarm)).toEqual({ sessions: 1, invitations: 1 });
    expect(await accessesOf(neighbour)).toEqual({ sessions: 1, invitations: 1 });
  });

  it('keeps the records of the person, with their name', async () => {
    const member = await insertMember(database);
    const animalId = await insertAnimal(database, member);

    await endAccess.execute(member);

    const { rows } = await database.query(
      `SELECT animals.id, users.name FROM animals
         JOIN memberships ON memberships.farm_id = animals.farm_id
          AND memberships.user_id = animals.registered_by
         JOIN users ON users.id = memberships.user_id
        WHERE animals.farm_id = $1`,
      [member.farmId],
    );
    expect(rows).toEqual([{ id: animalId, name: 'Maria' }]);
  });

  it('waits for a sign-in in progress and ends its session too', async () => {
    const member = await insertMember(database);
    await codeFor(member);
    const saved = Promise.withResolvers<undefined>();
    const mayCommit = Promise.withResolvers<undefined>();
    const signingIn = database.transaction(async (tx) => {
      await tx.query('UPDATE invitations SET code_used_at = now()');
      await tx.query(
        'INSERT INTO sessions (id, farm_id, user_id, token_hash) VALUES (uuidv7(), $1, $2, $3)',
        [member.farmId, member.userId, Buffer.from('hash')],
      );
      saved.resolve(undefined);
      await mayCommit.promise;
    });
    await saved.promise;

    const ending = endAccess.execute(member);

    await vi.waitFor(async () => {
      const { rowCount } = await database.query('SELECT pid FROM pg_locks WHERE NOT granted');
      expect(rowCount).toBe(1);
    });
    mayCommit.resolve(undefined);
    await signingIn;
    expect(await ending).toEqual({ ok: true });
    expect(await accessesOf(member)).toEqual({ sessions: 0, invitations: 0 });
  });

  it('waits for an invitation being created and cancels it too', async () => {
    const member = await insertMember(database);
    const saved = Promise.withResolvers<undefined>();
    const mayCommit = Promise.withResolvers<undefined>();
    // What Invite does, stopped before it commits.
    const inviting = database.transaction(async (tx) => {
      await cancelInvitations(tx, member);
      await tx.query(
        `INSERT INTO invitations (id, farm_id, user_id, link_hash, code_hash, expires_at)
         VALUES (uuidv7(), $1, $2, $3, $4, now() + interval '7 days')`,
        [member.farmId, member.userId, Buffer.from('link'), Buffer.from('code')],
      );
      saved.resolve(undefined);
      await mayCommit.promise;
    });
    await saved.promise;

    const ending = endAccess.execute(member);

    // Gives the other transaction time to run into the lock, or to finish if there is none.
    await Promise.race([ending, database.query('SELECT pg_sleep(0.3)')]);
    mayCommit.resolve(undefined);
    await inviting;
    expect(await ending).toEqual({ ok: true });
    expect(await accessesOf(member)).toEqual({ sessions: 0, invitations: 0 });
  });

  it('refuses someone who is a member of another farm only, and changes nothing', async () => {
    const { farmId } = await insertMember(database);
    const other = await insertMember(database);
    await tokenFor(other);

    const result = await endAccess.execute({ farmId, userId: other.userId });

    expect(result).toEqual({ ok: false, error: 'NOT_A_MEMBER' });
    expect(await accessesOf(other)).toEqual({ sessions: 1, invitations: 1 });
  });
});
