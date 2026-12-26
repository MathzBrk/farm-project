import { createHash, randomUUID } from 'node:crypto';

import { signInResponseSchema } from '@family-herd/contracts/access';
import express, { json } from 'express';
import { pinoHttp } from 'pino-http';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { CheckSession } from '../src/modules/access/application/use-cases/check-session';
import { Invite } from '../src/modules/access/application/use-cases/invite';
import { SignIn } from '../src/modules/access/application/use-cases/sign-in';
import { createAccessRouter } from '../src/modules/access/http/access-router';
import { createRequireSession } from '../src/modules/access/http/require-session';
import { Database } from '../src/platform/database';
import { createErrorHandler } from '../src/platform/errors';
import { sessionOf } from '../src/platform/session';
import { truncateAll } from './helpers/db';
import { createMemoryLogger } from './helpers/memory-logger';
import { insertMember, insertRow, type Member } from './helpers/records';
import { createTestServer } from './helpers/test-server';

const SIGN_IN = '/api/access/sign-in';
const TOKEN = 'token-of-the-phone';

describe('session check (integration)', () => {
  const { logger, lines } = createMemoryLogger('debug');
  const database = new Database(process.env.DATABASE_URL ?? '', logger);
  const invite = new Invite(database, 'https://app.test');
  const app = express();
  /** What reached the route behind the check. */
  const reached: unknown[] = [];

  app.use(pinoHttp({ logger }));
  app.use('/api', json(), createAccessRouter({ signIn: new SignIn(database) }));
  app.use('/api', createRequireSession({ checkSession: new CheckSession(database) }));
  app.post('/api/records', (_req, res) => {
    reached.push(sessionOf(res));
    res.json(sessionOf(res));
  });
  app.use(createErrorHandler({ exposeDetails: false }));

  beforeEach(async () => {
    await truncateAll(database);
    reached.length = 0;
    lines.length = 0;
  });
  afterAll(() => database.close());

  async function insertSession({ farmId, userId }: Member, token: string, lastUsed = '0 days') {
    await insertRow(database, 'sessions', {
      id: randomUUID(),
      farm_id: farmId,
      user_id: userId,
      token_hash: createHash('sha256').update(token).digest(),
    });
    await database.query(
      'UPDATE sessions SET last_used_at = now() - $1::interval WHERE farm_id = $2 AND user_id = $3',
      [lastUsed, farmId, userId],
    );
  }

  /** Whole hours since the session of this person was last marked as in use. */
  async function hoursUnmarked({ farmId, userId }: Member): Promise<number | undefined> {
    const { rows } = await database.query<{ hours: number }>(
      `SELECT floor(extract(epoch FROM now() - last_used_at) / 3600)::int AS hours
         FROM sessions WHERE farm_id = $1 AND user_id = $2`,
      [farmId, userId],
    );
    return rows[0]?.hours;
  }

  it('lets a valid session through', async () => {
    const member = await insertMember(database);
    await insertSession(member, TOKEN);

    const response = await request(app)
      .post('/api/records')
      .set('Authorization', `Bearer ${TOKEN}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual(member);
  });

  it('takes the farm and the author only from the session, never from the body', async () => {
    const member = await insertMember(database);
    const other = await insertMember(database);
    await insertSession(member, TOKEN);
    await insertSession(other, 'token-of-another-farm');

    const response = await request(app)
      .post('/api/records')
      .set('Authorization', `Bearer ${TOKEN}`)
      .send({ ...other, registeredBy: other.userId });

    expect(response.body).toEqual(member);
  });

  it.each([
    ['no session', undefined],
    ['a wrong session', 'Bearer wrong'],
    ['another kind of authorization', `Basic ${TOKEN}`],
    ['the token alone', TOKEN],
  ])('answers 401 to %s and does not reach the route', async (_case, authorization) => {
    await insertSession(await insertMember(database), TOKEN);
    const headers = authorization === undefined ? {} : { Authorization: authorization };

    const response = await request(app).post('/api/records').set(headers);

    expect(response.status).toBe(401);
    expect(response.headers['www-authenticate']).toBe('Bearer');
    expect(response.body).toMatchObject({ code: 'UNAUTHENTICATED' });
    expect(reached).toEqual([]);
  });

  it('answers 401 to a session not used for more than 180 days', async () => {
    await insertSession(await insertMember(database), TOKEN, '181 days');

    const response = await request(app)
      .post('/api/records')
      .set('Authorization', `Bearer ${TOKEN}`);

    expect(response.status).toBe(401);
  });

  it('accepts a session used less than 180 days ago, which starts to count again', async () => {
    const member = await insertMember(database);
    const other = await insertMember(database);
    await insertSession(member, TOKEN, '179 days');
    await insertSession(other, 'token-of-another-farm', '2 days');

    const response = await request(app)
      .post('/api/records')
      .set('Authorization', `Bearer ${TOKEN}`);

    expect(response.status).toBe(200);
    expect(await hoursUnmarked(member)).toBe(0);
    expect(await hoursUnmarked(other)).toBe(48);
  });

  it('does not write the last use again on the same day', async () => {
    const member = await insertMember(database);
    await insertSession(member, TOKEN, '23 hours');

    await request(app).post('/api/records').set('Authorization', `Bearer ${TOKEN}`).expect(200);

    expect(await hoursUnmarked(member)).toBe(23);
  });

  describe('logs', () => {
    /** A link and a code that work, with every form in which they could be logged. */
    async function anInvitation() {
      const invited = await invite.execute(await insertMember(database));
      if (!invited.ok) throw new Error(invited.error);
      const { code } = invited;
      const link = invited.link.split('#')[1] ?? '';
      return { link, code, secrets: [link, code, code.replace('-', '')] };
    }

    function expectLoggedWithout(secrets: string[]) {
      const logged = JSON.stringify(lines);
      expect(logged).toContain('request completed');
      expect(secrets.filter((secret) => logged.includes(secret))).toEqual([]);
    }

    it.each(['link', 'code'] as const)('have no secret of a sign-in by %s', async (way) => {
      const invitation = await anInvitation();

      const response = await request(app)
        .post(SIGN_IN)
        .send({ [way]: invitation[way] });

      const { token } = signInResponseSchema.parse(response.body);
      expectLoggedWithout([...invitation.secrets, token]);
    });

    it('have no secret of a refused sign-in', async () => {
      const { link, secrets } = await anInvitation();
      await database.query('UPDATE invitations SET expires_at = now()');

      const response = await request(app).post(SIGN_IN).send({ link });

      expect(response.status).toBe(401);
      expectLoggedWithout(secrets);
    });

    it('have no secret of a sign-in that cannot be read', async () => {
      const { link, secrets } = await anInvitation();

      const response = await request(app).post(SIGN_IN).type('json').send(`{"link":"${link}"`);

      expect(response.status).toBe(400);
      expectLoggedWithout(secrets);
    });

    it('have no session token', async () => {
      await insertSession(await insertMember(database), TOKEN);

      const response = await request(app)
        .post('/api/records')
        .set('Authorization', `Bearer ${TOKEN}`);

      expect(response.status).toBe(200);
      expectLoggedWithout([TOKEN]);
    });
  });

  it('keeps the session out of the logs of the real app', async () => {
    const server = createTestServer({ LOG_LEVEL: 'debug' });

    await request(server.app).get('/api/nope').set('Authorization', `Bearer ${TOKEN}`);

    await server.stop();
    const logged = JSON.stringify(server.lines);
    expect(logged).toContain('/api/nope');
    expect(logged).not.toContain(TOKEN);
  });
});
