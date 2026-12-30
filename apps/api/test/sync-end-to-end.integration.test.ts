import { randomUUID } from 'node:crypto';

import {
  pullResponseSchema,
  pushResponseSchema,
  type SyncOperation,
} from '@family-herd/contracts/sync';
import {
  type AnimalRecords,
  registerAnimal,
  registerCalving,
  registerInsemination,
  registerNote,
  registerPregnancy,
  type Result,
} from '@family-herd/domain/herd';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { truncateAll } from './helpers/db';
import {
  aNewAnimal,
  aNewCalf,
  anOperation,
  REGISTERED_AT,
  setFarmCover,
  TODAY,
} from './helpers/herd';
import { holdOpen, waitUntilBlocked } from './helpers/locks';
import { insertMember, insertRow, type Member } from './helpers/records';
import { signedIn } from './helpers/sign-in';
import { createTestServer } from './helpers/test-server';

const PUSH = '/api/sync/push';
const PULL = '/api/sync/pull';

describe('sync from sign-in to pull (integration)', () => {
  let server: ReturnType<typeof createTestServer>;

  beforeAll(() => {
    server = createTestServer();
  });
  beforeEach(() => truncateAll(server.database));
  afterAll(() => server.stop());

  /** Another person of the same farm. */
  async function insertRelative({ farmId }: Member): Promise<Member> {
    const userId = randomUUID();
    await insertRow(server.database, 'users', { id: userId, name: 'Ana' });
    await insertRow(server.database, 'memberships', { farm_id: farmId, user_id: userId });
    return { farmId, userId };
  }

  async function pulled(phone: string) {
    const response = await request(server.app).get(PULL).set('Authorization', phone).expect(200);
    return pullResponseSchema.parse(response.body);
  }

  const appliedAll = (operations: readonly SyncOperation[]) => ({
    results: operations.map(({ id }) => ({ operationId: id, status: 'applied', warnings: [] })),
  });

  it('gives a person the records of the whole family, with their authors', async () => {
    const maria = await insertMember(server.database);
    const ana = await insertRelative(maria);
    const [mariaPhone, anaPhone] = [await signedIn(server, maria), await signedIn(server, ana)];
    const mimosa = anOperation('registerAnimal', aNewAnimal({ name: 'Mimosa' }));
    const estrela = anOperation('registerAnimal', aNewAnimal({ name: 'Estrela' }));
    await request(server.app)
      .post(PUSH)
      .set('Authorization', mariaPhone)
      .send({ operations: [mimosa] })
      .expect(200);
    await request(server.app)
      .post(PUSH)
      .set('Authorization', anaPhone)
      .send({ operations: [estrela] })
      .expect(200);

    const response = await request(server.app).get(PULL).set('Authorization', anaPhone);

    const { animals, members } = pullResponseSchema.parse(response.body);
    expect(animals).toHaveLength(2);
    expect(animals).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: 'Mimosa', registeredBy: maria.userId }),
        expect.objectContaining({ name: 'Estrela', registeredBy: ana.userId }),
      ]),
    );
    expect(members.map(({ id }) => id).sort()).toEqual([maria.userId, ana.userId].sort());
  });

  it('gives a new farm empty lists, and nothing of another farm', async () => {
    const neighbour = await signedIn(server, await insertMember(server.database));
    await request(server.app)
      .post(PUSH)
      .set('Authorization', neighbour)
      .send({ operations: [anOperation('registerAnimal', aNewAnimal())] })
      .expect(200);
    const member = await insertMember(server.database);
    const phone = await signedIn(server, member);

    const response = await request(server.app).get(PULL).set('Authorization', phone);

    expect(response.status).toBe(200);
    expect(pullResponseSchema.parse(response.body)).toEqual({
      farm: { id: member.farmId, name: 'Fazenda' },
      members: [{ id: member.userId, name: 'Maria' }],
      farmCoverId: null,
      animals: [],
      photos: [],
      inseminations: [],
      pregnancies: [],
      pregnancyLosses: [],
      calvings: [],
      weanings: [],
      notes: [],
    });
  });

  it('gives the cover of the farm to the whole family, without its storage key', async () => {
    const maria = await insertMember(server.database);
    const anaPhone = await signedIn(server, await insertRelative(maria));
    const cover = randomUUID();
    await setFarmCover(server.database, maria, cover);

    const response = await request(server.app).get(PULL).set('Authorization', anaPhone);

    expect(pullResponseSchema.parse(response.body).farmCoverId).toBe(cover);
    expect(response.text).not.toContain(`/farm/${cover}`);
  });

  it('gives the new name of the farm to the whole family', async () => {
    const maria = await insertMember(server.database);
    const anaPhone = await signedIn(server, await insertRelative(maria));
    const mariaPhone = await signedIn(server, maria);
    const rename = anOperation('renameFarm', { name: ' Sítio Novo ' });

    const response = await request(server.app)
      .post(PUSH)
      .set('Authorization', mariaPhone)
      .send({ operations: [rename] });

    expect(response.body).toEqual(appliedAll([rename]));
    expect((await pulled(anaPhone)).farm).toEqual({ id: maria.farmId, name: 'Sítio Novo' });
  });

  it('refuses a record about an animal of another farm', async () => {
    const neighbour = await signedIn(server, await insertMember(server.database));
    const animal = anOperation('registerAnimal', aNewAnimal());
    await request(server.app)
      .post(PUSH)
      .set('Authorization', neighbour)
      .send({ operations: [animal] })
      .expect(200);
    const phone = await signedIn(server, await insertMember(server.database));
    const note = anOperation('registerNote', {
      noteId: randomUUID(),
      animalId: animal.data.animalId,
      body: 'Vacinada',
      notedOn: '2026-07-12',
    });

    const response = await request(server.app)
      .post(PUSH)
      .set('Authorization', phone)
      .send({ operations: [note] });

    expect(response.body).toEqual({
      results: [{ operationId: note.id, status: 'rejected', code: 'RECORD_NOT_FOUND' }],
    });
  });

  describe('with a cow, from her insemination to twins', () => {
    const [cowId, inseminationId] = [randomUUID(), randomUUID()];
    const cow = anOperation('registerAnimal', aNewAnimal({ animalId: cowId, name: 'Mimosa' }));
    const insemination = anOperation('registerInsemination', {
      inseminationId,
      cowId,
      fatherName: 'Sultão',
      occurredOn: '2025-01-10',
    });
    const pregnancy = anOperation('registerPregnancy', {
      pregnancyId: randomUUID(),
      cowId,
      inseminationId,
      confirmedOn: '2025-03-10',
    });
    const calving = anOperation('registerCalving', {
      calvingId: randomUUID(),
      cowId,
      inseminationId,
      occurredOn: '2025-10-20',
      stillbornCount: 0,
      fatherName: null,
      calves: [aNewCalf({ name: 'Cosme', sex: 'M' }), aNewCalf({ name: 'Damiana' })],
    });
    const note = anOperation('registerNote', {
      noteId: randomUUID(),
      animalId: cowId,
      body: 'Pariu sem ajuda',
      notedOn: '2025-10-20',
    });
    const story: SyncOperation[] = [cow, insemination, pregnancy, calving, note];

    /** What the phone shows before sending: the records that the domain makes. */
    function onThePhone({ userId }: Member) {
      const recording = { registeredBy: userId, registeredAt: REGISTERED_AT, today: TODAY };
      const animal = valueOf(registerAnimal(cow.data, { mother: null, calving: null }, recording));
      const empty: AnimalRecords = {
        animal,
        photos: [],
        inseminations: [],
        pregnancies: [],
        pregnancyLosses: [],
        calvings: [],
        offspring: [],
        weaning: null,
        notes: [],
      };
      const inseminated = valueOf(registerInsemination(empty, insemination.data, recording));
      const withInsemination = { ...empty, inseminations: [inseminated] };
      const pregnant = valueOf(
        registerPregnancy(withInsemination, inseminated, pregnancy.data, recording),
      );
      const born = valueOf(
        registerCalving(
          { ...withInsemination, pregnancies: [pregnant] },
          inseminated,
          calving.data,
          recording,
        ),
      );
      return {
        animals: [animal, ...born.calves],
        inseminations: [inseminated],
        pregnancies: [pregnant],
        calvings: [born.calving],
        notes: [valueOf(registerNote(note.data, recording))],
      };
    }

    it('gives back the same records that the domain made on the phone', async () => {
      const member = await insertMember(server.database);
      const phone = await signedIn(server, member);

      const response = await request(server.app)
        .post(PUSH)
        .set('Authorization', phone)
        .send({ operations: story });

      expect(pushResponseSchema.parse(response.body)).toEqual(appliedAll(story));
      const { animals, ...records } = await pulled(phone);
      const { animals: expected, ...others } = onThePhone(member);
      expect(animals.toSorted(byId)).toEqual(expected.toSorted(byId));
      expect(records).toMatchObject(others);
    });

    it('duplicates nothing when the same batch is sent again', async () => {
      const phone = await signedIn(server, await insertMember(server.database));
      await request(server.app)
        .post(PUSH)
        .set('Authorization', phone)
        .send({ operations: story })
        .expect(200);
      const before = await pulled(phone);

      const response = await request(server.app)
        .post(PUSH)
        .set('Authorization', phone)
        .send({ operations: story });

      expect(response.body).toEqual(appliedAll(story));
      expect(before.animals).toHaveLength(3);
      expect(await pulled(phone)).toEqual(before);
    });

    it('duplicates nothing when the same batch arrives twice at once', async () => {
      const phone = await signedIn(server, await insertMember(server.database));
      const release = await holdOpen(server.database, 'LOCK TABLE animals IN SHARE MODE');

      const both = Promise.all([
        request(server.app).post(PUSH).set('Authorization', phone).send({ operations: story }),
        request(server.app).post(PUSH).set('Authorization', phone).send({ operations: story }),
      ]);
      await waitUntilBlocked(server.database, 2);
      await release();
      const responses = await both;

      expect(responses.map(({ body }) => body as unknown)).toEqual([
        appliedAll(story),
        appliedAll(story),
      ]);
      const { animals, inseminations, pregnancies, calvings, notes } = await pulled(phone);
      expect(animals).toHaveLength(3);
      expect([inseminations, pregnancies, calvings, notes].map(({ length }) => length)).toEqual([
        1, 1, 1, 1,
      ]);
    });
  });

  describe('when an operation arrives again', () => {
    const animalId = randomUUID();
    const mimosa = anOperation('registerAnimal', aNewAnimal({ animalId, name: 'Mimosa' }));
    const renameTo = (name: string) => anOperation('updateAnimal', { animalId, changes: { name } });
    const sale = anOperation('registerExit', {
      animalId,
      leftOn: '2026-06-01',
      reason: 'sold',
      salePriceInCents: null,
      buyer: null,
    });
    const undo = anOperation('undoExit', { animalId, exitRegisteredAt: sale.registeredAt });

    it('keeps the correction that someone else made after an edit', async () => {
      const maria = await insertMember(server.database);
      const ana = await insertRelative(maria);
      const [mariaPhone, anaPhone] = [await signedIn(server, maria), await signedIn(server, ana)];
      const mistake = renameTo('Estrela');
      await request(server.app)
        .post(PUSH)
        .set('Authorization', mariaPhone)
        .send({ operations: [mimosa, mistake] })
        .expect(200);
      await request(server.app)
        .post(PUSH)
        .set('Authorization', anaPhone)
        .send({ operations: [renameTo('Mimosa')] })
        .expect(200);

      const response = await request(server.app)
        .post(PUSH)
        .set('Authorization', mariaPhone)
        .send({ operations: [mistake] });

      expect(response.body).toEqual(appliedAll([mistake]));
      expect((await pulled(mariaPhone)).animals).toMatchObject([{ name: 'Mimosa' }]);
    });

    it('keeps the last edit when the request that the phone gave up on lands last', async () => {
      const phone = await signedIn(server, await insertMember(server.database));
      const abandoned = [mimosa, renameTo('Estrela')];
      await request(server.app)
        .post(PUSH)
        .set('Authorization', phone)
        .send({ operations: [...abandoned, renameTo('Princesa')] })
        .expect(200);

      const response = await request(server.app)
        .post(PUSH)
        .set('Authorization', phone)
        .send({ operations: abandoned });

      expect(response.body).toEqual(appliedAll(abandoned));
      expect((await pulled(phone)).animals).toMatchObject([{ name: 'Princesa' }]);
    });

    it('does not bring back an exit that someone undid', async () => {
      const phone = await signedIn(server, await insertMember(server.database));
      await request(server.app)
        .post(PUSH)
        .set('Authorization', phone)
        .send({ operations: [mimosa, sale, undo] })
        .expect(200);

      const response = await request(server.app)
        .post(PUSH)
        .set('Authorization', phone)
        .send({ operations: [sale] });

      expect(response.body).toEqual(appliedAll([sale]));
      expect((await pulled(phone)).animals).toMatchObject([{ exit: null }]);
    });

    it('warns again that the ear tag was taken', async () => {
      const phone = await signedIn(server, await insertMember(server.database));
      const tagged = anOperation('registerAnimal', aNewAnimal({ earTag: '42' }));
      const repeated = anOperation('registerAnimal', aNewAnimal({ earTag: '42' }));
      await request(server.app)
        .post(PUSH)
        .set('Authorization', phone)
        .send({ operations: [tagged, repeated] })
        .expect(200);

      const response = await request(server.app)
        .post(PUSH)
        .set('Authorization', phone)
        .send({ operations: [repeated] });

      const warnings = [{ code: 'EAR_TAG_TAKEN', animalId: repeated.data.animalId }];
      expect(response.body).toEqual({
        results: [{ operationId: repeated.id, status: 'applied', warnings }],
      });
    });

    it('refuses nothing that it had accepted, even when later records depend on it', async () => {
      const phone = await signedIn(server, await insertMember(server.database));
      const insemination = anOperation('registerInsemination', {
        inseminationId: randomUUID(),
        cowId: animalId,
        fatherName: null,
        occurredOn: '2026-07-01',
      });
      const batch = [mimosa, sale, undo, insemination];
      const first = await request(server.app)
        .post(PUSH)
        .set('Authorization', phone)
        .send({ operations: batch });

      const second = await request(server.app)
        .post(PUSH)
        .set('Authorization', phone)
        .send({ operations: batch });

      expect(first.body).toEqual(appliedAll(batch));
      expect(second.body).toEqual(first.body);
    });

    it('runs once an operation that is twice in the same batch', async () => {
      const phone = await signedIn(server, await insertMember(server.database));
      const twice = renameTo('Estrela');
      const batch = [mimosa, twice, renameTo('Princesa'), twice];

      const response = await request(server.app)
        .post(PUSH)
        .set('Authorization', phone)
        .send({ operations: batch });

      expect(response.body).toEqual(appliedAll(batch));
      expect((await pulled(phone)).animals).toMatchObject([{ name: 'Princesa' }]);
    });
  });
});

const byId = (one: { id: string }, other: { id: string }) => one.id.localeCompare(other.id);

function valueOf<T>(result: Result<T, string>): T {
  if (!result.ok) throw new Error(result.error);
  return result.value;
}
