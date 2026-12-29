import { randomUUID } from 'node:crypto';

import { afterAll, afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import { ReadHerd } from '../src/modules/herd/application/use-cases/read-herd';
import { Database } from '../src/platform/database';
import { truncateAll } from './helpers/db';
import {
  insertCalving,
  insertInsemination,
  insertNote,
  insertPhoto,
  insertPregnancy,
  insertPregnancyLoss,
  insertWeaning,
  setFarmCover,
  voidedBy,
} from './helpers/herd';
import { waitUntilBlocked } from './helpers/locks';
import { createMemoryLogger } from './helpers/memory-logger';
import { insertAnimal, insertMember, type Member } from './helpers/records';

const EMPTY = {
  farmCoverId: null,
  animals: [],
  photos: [],
  inseminations: [],
  pregnancies: [],
  pregnancyLosses: [],
  calvings: [],
  weanings: [],
  notes: [],
};

describe('ReadHerd (integration)', () => {
  const database = new Database(
    process.env.DATABASE_URL ?? '',
    createMemoryLogger('silent').logger,
  );
  const useCase = new ReadHerd(database);
  let member: Member;
  let neighbor: Member;

  beforeEach(async () => {
    await truncateAll(database);
    member = await insertMember(database);
    neighbor = await insertMember(database);
  });
  afterEach(() => vi.unstubAllEnvs());
  afterAll(() => database.close());

  /** One record of each type about one cow, with dates at both ends of a day and of a year. */
  async function insertEverything(owner: Member, row = {}) {
    const registered = { registered_at: '2026-01-01T00:00:00.007Z', ...row };
    const cow = await insertAnimal(database, owner, { ...registered, born_on: '2020-01-01' });
    const insemination = await insertInsemination(database, owner, cow, {
      ...registered,
      father_name: 'Sultão',
      occurred_on: '2024-12-31',
    });
    const pregnancy = await insertPregnancy(database, owner, insemination, {
      ...registered,
      confirmed_on: '2025-01-01',
    });
    const loss = await insertPregnancyLoss(database, owner, pregnancy, {
      ...registered,
      occurred_on: '2025-02-28',
    });
    const calving = await insertCalving(database, owner, cow, {
      ...registered,
      insemination_id: insemination,
      occurred_on: '2025-10-01',
      stillborn_count: 1,
    });
    const weaning = await insertWeaning(database, owner, cow, registered);
    const photo = await insertPhoto(database, owner, cow, {
      ...registered,
      taken_on: '2026-01-01',
      uploaded_at: '2026-01-01T23:59:59.999Z',
    });
    const note = await insertNote(database, owner, cow, registered);
    return { cow, insemination, pregnancy, loss, calving, weaning, photo, note };
  }

  it('returns empty lists for a farm without animals', async () => {
    await insertEverything(neighbor);

    const herd = await useCase.execute(member.farmId);

    expect(herd).toEqual(EMPTY);
  });

  it('returns the id of the cover of this farm, not its key', async () => {
    const [photoId, ofNeighbor] = [randomUUID(), randomUUID()];
    await setFarmCover(database, member, photoId);
    await setFarmCover(database, neighbor, ofNeighbor);

    const herd = await useCase.execute(member.farmId);

    expect(herd).toEqual({ ...EMPTY, farmCoverId: photoId });
  });

  it('returns no cover when only another farm has one', async () => {
    await setFarmCover(database, neighbor, randomUUID());

    const herd = await useCase.execute(member.farmId);

    expect(herd.farmCoverId).toBeNull();
  });

  it('leaves undone records out', async () => {
    await insertEverything(member, voidedBy(member));

    const herd = await useCase.execute(member.farmId);

    expect(herd).toEqual(EMPTY);
  });

  // Behind UTC, ahead of it, and Brazil: a date read as a local `Date` would change its day.
  it.each(['America/Sao_Paulo', 'Pacific/Kiritimati', 'UTC'])(
    'returns the same dates and instants on a server in %s',
    async (timeZone) => {
      const ids = await insertEverything(member);
      await insertEverything(neighbor);
      const registration = {
        registeredBy: member.userId,
        registeredAt: '2026-01-01T00:00:00.007Z',
      };
      vi.stubEnv('TZ', timeZone);
      const url = new URL(process.env.DATABASE_URL ?? '');
      url.searchParams.set('options', `-c TimeZone=${timeZone}`);
      const abroad = new Database(url.href, createMemoryLogger('silent').logger);
      onTestFinished(() => abroad.close());
      const readHerd = new ReadHerd(abroad);

      const herd = await readHerd.execute(member.farmId);

      expect(herd).toEqual({
        farmCoverId: null,
        animals: [
          {
            id: ids.cow,
            name: null,
            earTag: null,
            sex: 'F',
            breed: null,
            bornOn: '2020-01-01',
            motherId: null,
            calvingId: null,
            fatherName: null,
            coverPhotoId: null,
            exit: null,
            ...registration,
          },
        ],
        photos: [
          {
            id: ids.photo,
            animalId: ids.cow,
            takenOn: '2026-01-01',
            uploadedAt: '2026-01-01T23:59:59.999Z',
            ...registration,
          },
        ],
        inseminations: [
          {
            id: ids.insemination,
            cowId: ids.cow,
            fatherName: 'Sultão',
            occurredOn: '2024-12-31',
            ...registration,
          },
        ],
        pregnancies: [
          {
            id: ids.pregnancy,
            cowId: ids.cow,
            inseminationId: ids.insemination,
            confirmedOn: '2025-01-01',
            ...registration,
          },
        ],
        pregnancyLosses: [
          {
            id: ids.loss,
            cowId: ids.cow,
            pregnancyId: ids.pregnancy,
            occurredOn: '2025-02-28',
            ...registration,
          },
        ],
        calvings: [
          {
            id: ids.calving,
            cowId: ids.cow,
            inseminationId: ids.insemination,
            occurredOn: '2025-10-01',
            stillbornCount: 1,
            ...registration,
          },
        ],
        weanings: [{ id: ids.weaning, calfId: ids.cow, occurredOn: '2025-08-10', ...registration }],
        notes: [
          {
            id: ids.note,
            animalId: ids.cow,
            body: 'Vacinada',
            notedOn: '2026-07-12',
            ...registration,
          },
        ],
      });
    },
  );

  it.each([
    [
      'a sale',
      { exit_reason: 'sold', sale_price: '9999999999.99', buyer: 'João' },
      { reason: 'sold', salePriceInCents: 999_999_999_999, buyer: 'João' },
    ],
    [
      'a sale without price and buyer',
      { exit_reason: 'sold' },
      { reason: 'sold', salePriceInCents: null, buyer: null },
    ],
    [
      'a death',
      { exit_reason: 'died', death_cause: 'Raio' },
      { reason: 'died', deathCause: 'Raio' },
    ],
  ])('returns %s', async (_case, row, expected) => {
    await insertAnimal(database, member, {
      left_on: '2026-06-01',
      exit_registered_by: member.userId,
      exit_registered_at: '2026-06-02T03:04:05.060Z',
      ...row,
    });

    const herd = await useCase.execute(member.farmId);

    expect(herd.animals[0]?.exit).toEqual({
      leftOn: '2026-06-01',
      registeredBy: member.userId,
      registeredAt: '2026-06-02T03:04:05.060Z',
      ...expected,
    });
  });

  it('shows one moment when a calving is recorded during the read', async () => {
    const cow = await insertAnimal(database, member);
    const calving = randomUUID();

    // The lock stops the read at the calvings, when it already read the animals. The calving
    // and its calf are saved before it goes on.
    const { pending } = await database.transaction(async (tx) => {
      await tx.query('LOCK TABLE calvings IN ACCESS EXCLUSIVE MODE');
      const reading = useCase.execute(member.farmId);
      await waitUntilBlocked(database, 1);
      await tx.query(
        `INSERT INTO calvings (id, farm_id, animal_id, occurred_on, registered_by, registered_at)
         VALUES ($1, $2, $3, '2026-10-20', $4, now())`,
        [calving, member.farmId, cow, member.userId],
      );
      await tx.query(
        `INSERT INTO animals (id, farm_id, sex, born_on, mother_id, calving_id, registered_by,
           registered_at)
         VALUES ($1, $2, 'F', '2026-10-20', $3, $4, $5, now())`,
        [randomUUID(), member.farmId, cow, calving, member.userId],
      );
      return { pending: reading };
    });
    const herd = await pending;

    expect(herd.animals.map(({ id }) => id)).toEqual([cow]);
    expect(herd.calvings).toEqual([]);
  });
});
