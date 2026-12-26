import { randomUUID } from 'node:crypto';

import { pullResponseSchema } from '@family-herd/contracts/sync';
import express from 'express';
import { pinoHttp } from 'pino-http';
import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { aFarm, FakeFarms } from '../src/modules/sync/farms.fake';
import { FakeHerd } from '../src/modules/sync/herd.fake';
import { createSyncModule } from '../src/modules/sync/sync.module';
import { createErrorHandler } from '../src/platform/errors';
import { type Session, setSession } from '../src/platform/session';
import { createMemoryLogger } from './helpers/memory-logger';

/** The router as `routes.ts` mounts it, for someone who is already signed in. */
function appWith(farms: Pick<FakeFarms, 'readHerd' | 'readFarm'>, farmId: string) {
  const { logger } = createMemoryLogger();
  const { operations } = new FakeHerd();
  const { readHerd, readFarm } = farms;
  const session: Session = { userId: randomUUID(), farmId };
  const app = express();
  app.use(pinoHttp({ logger }), (_req, res, next) => {
    setSession(res, session);
    next();
  });
  app.use('/api', createSyncModule({ operations, readHerd, readFarm, logger }).router);
  app.use(createErrorHandler({ exposeDetails: true }));
  return app;
}

describe('GET /api/sync/pull (integration)', () => {
  it('answers the whole farm in the format of the contract', async () => {
    const farm = aFarm('Sítio da Serra');
    const app = appWith(new FakeFarms(farm), farm.farm.id);

    const response = await request(app).get('/api/sync/pull');

    expect(response.status).toBe(200);
    expect(response.body).toEqual(farm);
    expect(pullResponseSchema.parse(response.body)).toEqual(farm);
  });

  it('reads the farm of the session, whatever the request says', async () => {
    const [own, other] = [aFarm('Sítio da Serra'), aFarm('Outra fazenda')];
    const app = appWith(new FakeFarms(own, other), own.farm.id);

    const response = await request(app).get('/api/sync/pull').query({ farmId: other.farm.id });

    expect(response.body).toEqual(own);
  });

  it.each(['readHerd', 'readFarm'] as const)(
    'answers 500, and not half of the farm, when %s fails',
    async (reader) => {
      const farm = aFarm('Sítio da Serra');
      const { readHerd, readFarm } = new FakeFarms(farm);
      const failure = { [reader]: () => Promise.reject(new Error('connection lost')) };
      const app = appWith({ readHerd, readFarm, ...failure }, farm.farm.id);

      const response = await request(app).get('/api/sync/pull');

      expect(response.status).toBe(500);
      expect(response.body).toMatchObject({ code: 'INTERNAL_SERVER_ERROR' });
    },
  );
});
