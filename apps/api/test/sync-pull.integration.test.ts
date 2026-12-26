import { randomUUID } from 'node:crypto';

import { type PullResponse, pullResponseSchema } from '@family-herd/contracts/sync';
import express from 'express';
import { pinoHttp } from 'pino-http';
import request from 'supertest';
import { describe, expect, it } from 'vitest';

import type { AccessModule } from '../src/modules/access/access.module';
import type { HerdModule } from '../src/modules/herd/herd.module';
import { createSyncModule } from '../src/modules/sync/sync.module';
import { createErrorHandler } from '../src/platform/errors';
import { type Session, setSession } from '../src/platform/session';
import { createMemoryLogger } from './helpers/memory-logger';

type Read<T extends (farmId: string) => Promise<unknown>> = Awaited<ReturnType<T>>;
type Herd = Read<HerdModule['readHerd']>;
type Farm = Read<AccessModule['readFarm']>;

/** Stands in for the access and herd modules: keeps the data of each farm in memory. */
class FakeFarms {
  /** The animal that someone who has just joined records when the herd is read. */
  newcomer: { member: Farm['members'][number]; animal: Herd['animals'][number] } | undefined;
  private readonly farms: ReadonlyMap<string, { access: Farm; herd: Herd }>;

  constructor(...farms: PullResponse[]) {
    this.farms = new Map(
      farms.map(({ farm, members, ...herd }) => [farm.id, { access: { farm, members }, herd }]),
    );
  }

  readonly readHerd: HerdModule['readHerd'] = async (farmId) => {
    const { access, herd } = this.find(farmId);
    // Takes a while, so a farm read at the same time would miss the newcomer.
    await new Promise((resolve) => setImmediate(resolve));
    if (!this.newcomer) return herd;
    access.members.push(this.newcomer.member);
    return { ...herd, animals: [...herd.animals, this.newcomer.animal] };
  };

  readonly readFarm: AccessModule['readFarm'] = (farmId) => {
    const { farm, members } = this.find(farmId).access;
    return Promise.resolve({ farm, members: [...members] });
  };

  private find(farmId: string) {
    const data = this.farms.get(farmId);
    if (!data) throw new Error('Unknown farm');
    return data;
  }
}

function anAnimal(registeredBy: string): Herd['animals'][number] {
  return {
    id: randomUUID(),
    name: 'Mimosa',
    earTag: null,
    sex: 'F',
    breed: null,
    bornOn: null,
    motherId: null,
    calvingId: null,
    fatherName: null,
    coverPhotoId: null,
    exit: null,
    registeredBy,
    registeredAt: '2026-12-01T12:00:00.000Z',
  };
}

/** A farm with one member and one record of each kind. */
function aFarm(name: string): PullResponse {
  const member = { id: randomUUID(), name: 'Maria' };
  const cow = anAnimal(member.id);
  const registration = { registeredBy: member.id, registeredAt: '2026-12-01T12:00:00.000Z' };
  const event = { ...registration, cowId: cow.id, occurredOn: '2026-01-10' };
  const inseminationId = randomUUID();
  const pregnancyId = randomUUID();
  return {
    farm: { id: randomUUID(), name },
    members: [member],
    animals: [cow],
    photos: [
      {
        ...registration,
        id: randomUUID(),
        animalId: cow.id,
        takenOn: '2026-01-10',
        uploadedAt: null,
      },
    ],
    inseminations: [{ ...event, id: inseminationId, fatherName: null }],
    pregnancies: [
      {
        ...registration,
        id: pregnancyId,
        cowId: cow.id,
        inseminationId,
        confirmedOn: '2026-03-10',
      },
    ],
    pregnancyLosses: [{ ...event, id: randomUUID(), pregnancyId }],
    calvings: [{ ...event, id: randomUUID(), inseminationId: null, stillbornCount: 0 }],
    weanings: [{ ...registration, id: randomUUID(), calfId: cow.id, occurredOn: '2026-01-10' }],
    notes: [
      {
        ...registration,
        id: randomUUID(),
        animalId: null,
        body: 'Choveu',
        notedOn: '2026-01-10',
      },
    ],
  };
}

/** Only the push applies operations. */
const unused = () => Promise.reject(new Error('The pull must not write'));
const operations: HerdModule['operations'] = {
  registerAnimal: unused,
  updateAnimal: unused,
  registerExit: unused,
  undoExit: unused,
  registerInsemination: unused,
  registerPregnancy: unused,
  registerPregnancyLoss: unused,
  registerCalving: unused,
  registerWeaning: unused,
  correctEventDate: unused,
  correctInseminationFather: unused,
  registerPhoto: unused,
  setCoverPhoto: unused,
  registerNote: unused,
  updateNote: unused,
  voidRecord: unused,
};

/** The router as `routes.ts` mounts it, for someone who is already signed in. */
function appWith(farms: Pick<FakeFarms, 'readHerd' | 'readFarm'>, farmId: string) {
  const { logger } = createMemoryLogger();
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

  it('knows the author of a record made by someone who joined during the pull', async () => {
    const farm = aFarm('Sítio da Serra');
    const farms = new FakeFarms(farm);
    const member = { id: randomUUID(), name: 'João' };
    farms.newcomer = { member, animal: anAnimal(member.id) };
    const app = appWith(farms, farm.farm.id);

    const response = await request(app).get('/api/sync/pull');

    const { animals, members } = pullResponseSchema.parse(response.body);
    expect(animals.map(({ registeredBy }) => registeredBy)).toContain(member.id);
    expect(members).toContainEqual(member);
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
