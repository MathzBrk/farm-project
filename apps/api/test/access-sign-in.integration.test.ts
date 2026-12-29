import { createHash } from 'node:crypto';

import { signInResponseSchema } from '@family-herd/contracts/access';
import express, { json } from 'express';
import { pinoHttp } from 'pino-http';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { Invite } from '../src/modules/access/application/use-cases/invite';
import { SignIn } from '../src/modules/access/application/use-cases/sign-in';
import { createAccessRouter } from '../src/modules/access/http/access-router';
import { Database } from '../src/platform/database';
import { createErrorHandler } from '../src/platform/errors';
import { truncateAll } from './helpers/db';
import { createMemoryLogger } from './helpers/memory-logger';
import { insertMember, insertRow, type Member } from './helpers/records';

const SIGN_IN = '/api/access/sign-in';
const REFUSED = {
  type: 'about:blank',
  title: 'Unauthorized',
  status: 401,
  code: 'UNAUTHENTICATED',
  detail: 'This link or code does not work',
};

describe('POST /api/access/sign-in (integration)', () => {
  const { logger } = createMemoryLogger('silent');
  const database = new Database(process.env.DATABASE_URL ?? '', logger);
  const invite = new Invite(database, 'https://app.test');
  let app: express.Express;

  beforeEach(async () => {
    await truncateAll(database);
    app = express();
    // As the real app behind its proxy: the address is the one the proxy saw.
    app.set('trust proxy', 1);
    app.use(pinoHttp({ logger }));
    app.use('/api', json(), createAccessRouter({ signIn: new SignIn(database) }));
    app.use(createErrorHandler({ exposeDetails: false }));
  });
  afterAll(() => database.close());

  /** The two bodies that let the person in, as the app sends them. */
  async function anInvitationFor(member: Member) {
    const invited = await invite.execute(member);
    if (!invited.ok) throw new Error(invited.error);
    return { byLink: { link: invited.link.split('#')[1] }, byCode: { code: invited.code } };
  }

  async function sessions() {
    const { rows } = await database.query('SELECT farm_id, user_id, token_hash FROM sessions');
    return rows;
  }

  it.each(['byLink', 'byCode'] as const)('signs the person in (%s)', async (way) => {
    const member = await insertMember(database);
    const invitation = await anInvitationFor(member);

    const response = await request(app).post(SIGN_IN).send(invitation[way]);

    expect(response.status).toBe(200);
    const { token, person, farm } = signInResponseSchema.parse(response.body);
    expect(person).toEqual({ id: member.userId, name: 'Maria' });
    expect(farm).toEqual({ id: member.farmId, name: 'Fazenda' });
    expect(await sessions()).toEqual([
      {
        farm_id: member.farmId,
        user_id: member.userId,
        token_hash: createHash('sha256').update(token).digest(),
      },
    ]);
  });

  it('signs in to the farm of the invitation when the person belongs to two', async () => {
    const member = await insertMember(database);
    const other = await insertMember(database);
    await insertRow(database, 'memberships', { farm_id: other.farmId, user_id: member.userId });
    await anInvitationFor(member);
    const invitation = await anInvitationFor({ farmId: other.farmId, userId: member.userId });

    const response = await request(app).post(SIGN_IN).send(invitation.byLink);

    expect(response.body).toMatchObject({
      person: { id: member.userId },
      farm: { id: other.farmId },
    });
  });

  it.each([
    ['link', 'byLink'],
    ['code', 'byCode'],
  ] as const)('refuses the %s a second time', async (_name, way) => {
    const invitation = await anInvitationFor(await insertMember(database));
    await request(app).post(SIGN_IN).send(invitation[way]).expect(200);

    const response = await request(app).post(SIGN_IN).send(invitation[way]);

    expect(response.status).toBe(401);
    expect(response.body).toEqual(REFUSED);
    expect(await sessions()).toHaveLength(1);
  });

  it.each([
    ['code', 'link', 'byLink', 'byCode'],
    ['link', 'code', 'byCode', 'byLink'],
  ] as const)('accepts the %s after the %s was used', async (_other, _used, first, second) => {
    const invitation = await anInvitationFor(await insertMember(database));
    await request(app).post(SIGN_IN).send(invitation[first]).expect(200);

    const response = await request(app).post(SIGN_IN).send(invitation[second]);

    expect(response.status).toBe(200);
    expect(await sessions()).toHaveLength(2);
  });

  it.each(['byLink', 'byCode'] as const)(
    'gives one session to two simultaneous requests (%s)',
    async (way) => {
      const invitation = await anInvitationFor(await insertMember(database));

      const responses = await Promise.all([
        request(app).post(SIGN_IN).send(invitation[way]),
        request(app).post(SIGN_IN).send(invitation[way]),
      ]);

      expect(responses.map((response) => response.status).sort()).toEqual([200, 401]);
      expect(await sessions()).toHaveLength(1);
    },
  );

  it('does not use the link when its address is only opened', async () => {
    const invitation = await anInvitationFor(await insertMember(database));

    await request(app).get(SIGN_IN).query(invitation.byLink);

    const { rows } = await database.query('SELECT link_used_at FROM invitations');
    expect(rows).toEqual([{ link_used_at: null }]);
  });

  it.each([{ link: 'wrong' }, { code: 'AAAA-AAAA' }, { code: '-' }])(
    'refuses %j, which was never given',
    async (body) => {
      await anInvitationFor(await insertMember(database));

      const response = await request(app).post(SIGN_IN).send(body);

      expect(response.status).toBe(401);
      expect(response.body).toEqual(REFUSED);
    },
  );

  it.each(['byLink', 'byCode'] as const)('refuses an expired invitation (%s)', async (way) => {
    const invitation = await anInvitationFor(await insertMember(database));
    await database.query('UPDATE invitations SET expires_at = now()');

    const response = await request(app).post(SIGN_IN).send(invitation[way]);

    expect(response.status).toBe(401);
    expect(response.body).toEqual(REFUSED);
  });

  it.each(['byLink', 'byCode'] as const)(
    'refuses an invitation cancelled by a newer one (%s)',
    async (way) => {
      const member = await insertMember(database);
      const cancelled = await anInvitationFor(member);
      await anInvitationFor(member);

      const response = await request(app).post(SIGN_IN).send(cancelled[way]);

      expect(response.status).toBe(401);
      expect(response.body).toEqual(REFUSED);
    },
  );

  it('accepts the code in lower case, with spaces', async () => {
    const { byCode } = await anInvitationFor(await insertMember(database));
    const typed = ` ${byCode.code.toLowerCase().replace('-', ' ')} `;

    const response = await request(app).post(SIGN_IN).send({ code: typed });

    expect(response.status).toBe(200);
  });

  describe('after ten wrong attempts from one address', () => {
    beforeEach(async () => {
      for (let attempt = 0; attempt < 10; attempt++) {
        await request(app).post(SIGN_IN).send({ code: 'WRONG' }).expect(401);
      }
    });

    it('answers 429 to the next wrong one, saying when to try again', async () => {
      const response = await request(app).post(SIGN_IN).send({ code: 'WRONG' });

      expect(response.status).toBe(429);
      expect(response.body).toMatchObject({ status: 429, code: 'TOO_MANY_REQUESTS' });
      expect(Number(response.headers['retry-after'])).toBeGreaterThan(14 * 60);
    });

    it('answers 429 to a right one too, without using it up', async () => {
      const invitation = await anInvitationFor(await insertMember(database));

      const response = await request(app).post(SIGN_IN).send(invitation.byCode);

      expect(response.status).toBe(429);
      const { rows } = await database.query('SELECT code_used_at FROM invitations');
      expect(rows).toEqual([{ code_used_at: null }]);
    });

    it('lets another address in', async () => {
      const invitation = await anInvitationFor(await insertMember(database));

      const response = await request(app)
        .post(SIGN_IN)
        .set('X-Forwarded-For', '203.0.113.7')
        .send(invitation.byCode);

      expect(response.status).toBe(200);
    });
  });

  it('does not count right attempts or malformed requests as wrong ones', async () => {
    const invitation = await anInvitationFor(await insertMember(database));
    for (let attempt = 0; attempt < 9; attempt++) {
      await request(app).post(SIGN_IN).send({ code: 'WRONG' }).expect(401);
    }
    await request(app).post(SIGN_IN).send(invitation.byLink).expect(200);
    await request(app).post(SIGN_IN).send(invitation.byCode).expect(200);
    await request(app).post(SIGN_IN).send({}).expect(400);

    const response = await request(app).post(SIGN_IN).send({ code: 'WRONG' });

    expect(response.status).toBe(401);
  });

  describe('with a counter of attempts, as on Cloudflare Workers', () => {
    /** Accepts one attempt of each address. */
    function aCounter() {
      const seen = new Set<string>();
      return {
        limit: ({ key }: { key: string }) =>
          Promise.resolve({ success: seen.size !== seen.add(key).size }),
      };
    }

    beforeEach(() => {
      app = express();
      app.use(pinoHttp({ logger }));
      const signIn = new SignIn(database);
      app.use('/api', json(), createAccessRouter({ signIn, signInAttempts: aCounter() }));
      app.use(createErrorHandler({ exposeDetails: false }));
    });

    it('answers 429 when the counter refuses the address, without using the code up', async () => {
      const invitation = await anInvitationFor(await insertMember(database));
      await request(app).post(SIGN_IN).set('CF-Connecting-IP', '203.0.113.7').send({ code: 'NO' });

      const response = await request(app)
        .post(SIGN_IN)
        .set('CF-Connecting-IP', '203.0.113.7')
        .send(invitation.byCode);

      expect(response.status).toBe(429);
      expect(response.body).toMatchObject({ status: 429, code: 'TOO_MANY_REQUESTS' });
      expect(response.headers['retry-after']).toBe('60');
      const { rows } = await database.query('SELECT code_used_at FROM invitations');
      expect(rows).toEqual([{ code_used_at: null }]);
    });

    it('counts the addresses of one IPv6 network together', async () => {
      await request(app).post(SIGN_IN).set('CF-Connecting-IP', '2001:db8::1').send({ code: 'NO' });

      const response = await request(app)
        .post(SIGN_IN)
        .set('CF-Connecting-IP', '2001:db8::2')
        .send({ code: 'NO' });

      expect(response.status).toBe(429);
    });

    it('lets another address in', async () => {
      const invitation = await anInvitationFor(await insertMember(database));
      await request(app).post(SIGN_IN).set('CF-Connecting-IP', '203.0.113.7').send({ code: 'NO' });

      const response = await request(app)
        .post(SIGN_IN)
        .set('CF-Connecting-IP', '203.0.113.8')
        .send(invitation.byCode);

      expect(response.status).toBe(200);
    });
  });

  it('answers 400 to a body that is neither a link nor a code', async () => {
    const response = await request(app).post(SIGN_IN).send({ name: 'Maria' });

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ code: 'VALIDATION_FAILED' });
  });
});
