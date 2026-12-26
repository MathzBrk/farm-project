import { randomUUID } from 'node:crypto';

import express, { json } from 'express';
import { pinoHttp } from 'pino-http';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { createAccessModule } from '../src/modules/access/access.module';
import { EndAccess } from '../src/modules/access/application/use-cases/end-access';
import { Invite } from '../src/modules/access/application/use-cases/invite';
import { Database } from '../src/platform/database';
import { sessionOf } from '../src/platform/session';
import { truncateAll } from './helpers/db';
import { createMemoryLogger } from './helpers/memory-logger';
import { insertMember, insertRow } from './helpers/records';

describe('access module (integration)', () => {
  const { logger } = createMemoryLogger('silent');
  const database = new Database(process.env.DATABASE_URL ?? '', logger);
  const access = createAccessModule({ database });
  const invite = new Invite(database, 'https://app.test');
  const endAccess = new EndAccess(database);

  beforeEach(() => truncateAll(database));
  afterAll(() => database.close());

  it('signs a phone in with what the script printed, and recognizes it afterwards', async () => {
    const member = await insertMember(database);
    const invited = await invite.execute(member);
    if (!invited.ok) throw new Error(invited.error);
    const app = express();
    app.use(pinoHttp({ logger }));
    app.use('/api', json(), access.router, access.requireSession);
    app.get('/api/me', (_req, res) => res.json(sessionOf(res)));
    const signedIn = await request(app)
      .post('/api/access/sign-in')
      .send({ code: invited.code })
      .expect(200);
    const { token } = signedIn.body as { token: string };

    const response = await request(app).get('/api/me').set('Authorization', `Bearer ${token}`);

    expect(response.body).toEqual(member);
  });

  it('reads the farm and its members, and nobody from another farm', async () => {
    const { farmId, userId } = await insertMember(database);
    await insertMember(database);
    const ana = randomUUID();
    await insertRow(database, 'users', { id: ana, name: 'Ana' });
    await insertRow(database, 'memberships', { farm_id: farmId, user_id: ana });

    const result = await access.readFarm(farmId);

    expect(result).toEqual({
      farm: { id: farmId, name: 'Fazenda' },
      members: [
        { id: ana, name: 'Ana' },
        { id: userId, name: 'Maria' },
      ],
    });
  });

  it('still reads a person whose access ended, who is the author of old records', async () => {
    const member = await insertMember(database);
    await endAccess.execute(member);

    const { members } = await access.readFarm(member.farmId);

    expect(members).toEqual([{ id: member.userId, name: 'Maria' }]);
  });

  it('fails for a farm that does not exist', async () => {
    const result = access.readFarm(randomUUID());

    await expect(result).rejects.toThrow('does not exist');
  });
});
