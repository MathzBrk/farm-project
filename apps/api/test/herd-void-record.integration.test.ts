import { randomUUID } from 'node:crypto';

import { coverPhoto } from '@family-herd/domain/herd';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { lockAnimalRecords } from '../src/modules/herd/application/queries/lock-animal-records';
import { RegisterCalving } from '../src/modules/herd/application/use-cases/register-calving';
import { VoidRecord } from '../src/modules/herd/application/use-cases/void-record';
import { Database } from '../src/platform/database';
import { truncateAll } from './helpers/db';
import {
  aNewCalf,
  anOperation,
  contextOf,
  insertCalving,
  insertInsemination,
  insertNote,
  insertPhoto,
  insertPregnancy,
  insertPregnancyLoss,
  insertWeaning,
  REGISTERED_AT,
  rowOf,
  rowsOf,
  voidedBy,
} from './helpers/herd';
import { holdOpen, waitUntilBlocked } from './helpers/locks';
import { createMemoryLogger } from './helpers/memory-logger';
import { insertAnimal, insertMember, insertRow, type Member } from './helpers/records';

const TABLES = {
  insemination: 'inseminations',
  pregnancy: 'pregnancies',
  pregnancyLoss: 'pregnancy_losses',
  calving: 'calvings',
  weaning: 'weanings',
  animal: 'animals',
  photo: 'animal_photos',
  note: 'notes',
} as const;

type RecordType = keyof typeof TABLES;

const TYPES = Object.keys(TABLES) as RecordType[];

describe('VoidRecord (integration)', () => {
  const database = new Database(
    process.env.DATABASE_URL ?? '',
    createMemoryLogger('silent').logger,
  );
  const useCase = new VoidRecord(database);
  /** Who recorded everything; `member`, of the same farm, is who undoes it. */
  let author: Member;
  let member: Member;
  let neighbor: Member;
  let animal: string;

  beforeEach(async () => {
    await truncateAll(database);
    author = await insertMember(database);
    member = { ...author, userId: randomUUID() };
    await insertRow(database, 'users', { id: member.userId, name: 'João' });
    await insertRow(database, 'memberships', { farm_id: member.farmId, user_id: member.userId });
    neighbor = await insertMember(database);
    animal = await insertAnimal(database, author);
  });
  afterAll(() => database.close());

  const voidOf = (recordType: RecordType, recordId: string) =>
    anOperation('voidRecord', { recordType, recordId });

  /** One record of the type, with nothing that depends on it. */
  async function insertLoneRecord(type: RecordType, owner: Member, row = {}): Promise<string> {
    if (type === 'animal') return insertAnimal(database, owner, row);
    const about = await insertAnimal(database, owner);
    if (type === 'pregnancy' || type === 'pregnancyLoss') {
      const insemination = await insertInsemination(database, owner, about);
      if (type === 'pregnancy') return insertPregnancy(database, owner, insemination, row);
      const pregnancy = await insertPregnancy(database, owner, insemination);
      return insertPregnancyLoss(database, owner, pregnancy, row);
    }
    const insert = {
      insemination: insertInsemination,
      calving: insertCalving,
      weaning: insertWeaning,
      photo: insertPhoto,
      note: insertNote,
    }[type];
    return insert(database, owner, about, row);
  }

  /** What makes an animal impossible to undo. */
  const OWN_RECORDS: [string, (id: string) => Promise<unknown>][] = [
    ['a photo', (id) => insertPhoto(database, author, id)],
    ['a note', (id) => insertNote(database, author, id)],
    ['an insemination', (id) => insertInsemination(database, author, id)],
    ['a calving', (id) => insertCalving(database, author, id)],
    ['a weaning', (id) => insertWeaning(database, author, id)],
    ['offspring', (id) => insertAnimal(database, author, { mother_id: id })],
    [
      'an exit',
      (id) =>
        database.query(
          `UPDATE animals SET left_on = '2026-12-01', exit_reason = 'died',
             exit_registered_by = $2, exit_registered_at = now() WHERE id = $1`,
          [id, author.userId],
        ),
    ],
  ];

  describe('undoing', () => {
    it.each(TYPES)('keeps the row of a %s, with who undid it and when', async (type) => {
      const id = await insertLoneRecord(type, author);
      const before = await rowOf(database, TABLES[type], id);

      const result = await useCase.execute(voidOf(type, id), contextOf(member));

      const { voided_at: voidedAt, ...after } = await rowOf(database, TABLES[type], id);
      expect(result).toEqual({ status: 'applied', warnings: [] });
      expect({ ...after, voided_at: null }).toEqual({ ...before, voided_by: member.userId });
      expect(new Date(String(voidedAt)).toISOString()).toBe(REGISTERED_AT);
    });

    it('undoes a calving and its calves together', async () => {
      const calving = await insertCalving(database, author, animal);
      const birth = { mother_id: animal, calving_id: calving };
      const calves = [
        await insertAnimal(database, author, birth),
        await insertAnimal(database, author, birth),
      ];

      const result = await useCase.execute(voidOf('calving', calving), contextOf(member));

      expect(result).toEqual({ status: 'applied', warnings: [] });
      expect(await rowOf(database, 'calvings', calving)).toMatchObject({
        voided_by: member.userId,
      });
      expect(await rowOf(database, 'animals', animal)).toMatchObject({ voided_by: null });
      for (const calf of calves) {
        expect(await rowOf(database, 'animals', calf)).toMatchObject({ voided_by: member.userId });
      }
    });

    it('frees the ear tag of the animal', async () => {
      const id = await insertAnimal(database, author, { ear_tag: '42' });

      const result = await useCase.execute(voidOf('animal', id), contextOf(member));

      const heir = insertAnimal(database, author, { ear_tag: '42' });
      expect(result).toEqual({ status: 'applied', warnings: [] });
      await expect(heir).resolves.toBeTypeOf('string');
    });

    it('shows the latest photo after the cover is undone', async () => {
      const cover = await insertPhoto(database, author, animal, { taken_on: '2026-01-01' });
      await insertPhoto(database, author, animal, { taken_on: '2026-02-01' });
      const latest = await insertPhoto(database, author, animal, { taken_on: '2026-03-01' });
      await database.query('UPDATE animals SET cover_photo_id = $2 WHERE id = $1', [animal, cover]);

      const result = await useCase.execute(voidOf('photo', cover), contextOf(member));

      const records = await database.transaction((tx) =>
        lockAnimalRecords(tx, member.farmId, animal),
      );
      expect(result).toEqual({ status: 'applied', warnings: [] });
      expect(records && coverPhoto(records)?.id).toBe(latest);
    });
  });

  describe('linked records', () => {
    it('refuses an insemination with a pregnancy', async () => {
      const id = await insertInsemination(database, author, animal);
      await insertPregnancy(database, author, id);

      const result = await useCase.execute(voidOf('insemination', id), contextOf(member));

      expect(result).toEqual({ status: 'rejected', code: 'HAS_LINKED_RECORDS' });
      expect(await rowOf(database, 'inseminations', id)).toMatchObject({ voided_at: null });
    });

    it('refuses an insemination with a calving', async () => {
      const id = await insertInsemination(database, author, animal);
      await insertCalving(database, author, animal, { insemination_id: id });

      const result = await useCase.execute(voidOf('insemination', id), contextOf(member));

      expect(result).toEqual({ status: 'rejected', code: 'HAS_LINKED_RECORDS' });
    });

    it('accepts an insemination whose pregnancy was undone', async () => {
      const id = await insertInsemination(database, author, animal);
      await insertPregnancy(database, author, id, voidedBy(author));

      const result = await useCase.execute(voidOf('insemination', id), contextOf(member));

      expect(result).toEqual({ status: 'applied', warnings: [] });
    });

    it('refuses a pregnancy with a loss', async () => {
      const id = await insertPregnancy(
        database,
        author,
        await insertInsemination(database, author, animal),
      );
      await insertPregnancyLoss(database, author, id);

      const result = await useCase.execute(voidOf('pregnancy', id), contextOf(member));

      expect(result).toEqual({ status: 'rejected', code: 'HAS_LINKED_RECORDS' });
    });

    it('refuses a pregnancy whose insemination has a calving', async () => {
      const insemination = await insertInsemination(database, author, animal);
      const id = await insertPregnancy(database, author, insemination);
      await insertCalving(database, author, animal, { insemination_id: insemination });

      const result = await useCase.execute(voidOf('pregnancy', id), contextOf(member));

      expect(result).toEqual({ status: 'rejected', code: 'HAS_LINKED_RECORDS' });
    });

    it.each(OWN_RECORDS)('refuses an animal with %s', async (_case, insertOwnRecord) => {
      await insertOwnRecord(animal);

      const result = await useCase.execute(voidOf('animal', animal), contextOf(member));

      expect(result).toEqual({ status: 'rejected', code: 'HAS_LINKED_RECORDS' });
      expect(await rowOf(database, 'animals', animal)).toMatchObject({ voided_at: null });
    });

    it.each(OWN_RECORDS)(
      'undoes nothing of a calving when one of its calves has %s',
      async (_case, insertOwnRecord) => {
        const calving = await insertCalving(database, author, animal);
        const birth = { mother_id: animal, calving_id: calving };
        await insertAnimal(database, author, birth);
        await insertOwnRecord(await insertAnimal(database, author, birth));

        const result = await useCase.execute(voidOf('calving', calving), contextOf(member));

        const calvings = await rowsOf(database, 'calvings');
        const animals = await rowsOf(database, 'animals');
        expect(result).toEqual({ status: 'rejected', code: 'HAS_LINKED_RECORDS' });
        expect([...calvings, ...animals].map(({ voided_at: at }) => at)).not.toContainEqual(
          expect.any(String),
        );
      },
    );
  });

  describe('sending again', () => {
    it.each(TYPES)('keeps who undid a %s first', async (type) => {
      const id = await insertLoneRecord(type, author, voidedBy(author));
      const before = await rowOf(database, TABLES[type], id);

      const result = await useCase.execute(voidOf(type, id), contextOf(member));

      expect(result).toEqual({ status: 'applied', warnings: [] });
      expect(await rowOf(database, TABLES[type], id)).toEqual(before);
    });

    it('keeps one author when two people undo the same record at once', async () => {
      const id = await insertNote(database, author, animal);
      const release = await holdOpen(
        database,
        'SELECT id FROM animals WHERE farm_id = $1 AND id = $2 FOR UPDATE',
        [member.farmId, animal],
      );

      const first = useCase.execute(voidOf('note', id), contextOf(author));
      await waitUntilBlocked(database, 1);
      const second = useCase.execute(voidOf('note', id), contextOf(member));
      await waitUntilBlocked(database, 2);
      await release();
      const results = await Promise.all([first, second]);

      expect(results.map(({ status }) => status)).toEqual(['applied', 'applied']);
      expect(await rowOf(database, 'notes', id)).toMatchObject({ voided_by: author.userId });
    });

    it('does not bring back an undone calving when it is sent again', async () => {
      const calves = [aNewCalf()];
      const calving = anOperation('registerCalving', {
        calvingId: randomUUID(),
        cowId: animal,
        inseminationId: null,
        occurredOn: '2026-10-20',
        stillbornCount: 0,
        fatherName: null,
        calves,
      });
      const registerCalving = new RegisterCalving(database);
      await registerCalving.execute(calving, contextOf(author));
      await useCase.execute(voidOf('calving', calving.data.calvingId), contextOf(member));
      const before = [await rowsOf(database, 'calvings'), await rowsOf(database, 'animals')];

      const result = await registerCalving.execute(calving, contextOf(author));

      expect(result).toEqual({ status: 'applied', warnings: [] });
      expect([await rowsOf(database, 'calvings'), await rowsOf(database, 'animals')]).toEqual(
        before,
      );
    });
  });

  describe('finding', () => {
    it.each(TYPES)('does not find a %s that does not exist', async (type) => {
      const operation = voidOf(type, randomUUID());

      const result = await useCase.execute(operation, contextOf(member));

      expect(result).toEqual({ status: 'rejected', code: 'RECORD_NOT_FOUND' });
    });

    it.each(TYPES)('does not find or undo a %s of another farm', async (type) => {
      const id = await insertLoneRecord(type, neighbor);

      const result = await useCase.execute(voidOf(type, id), contextOf(member));

      expect(result).toEqual({ status: 'rejected', code: 'RECORD_NOT_FOUND' });
      expect(await rowOf(database, TABLES[type], id)).toMatchObject({ voided_at: null });
    });
  });

  it('waits for a record made on the animal at the same time and sees it', async () => {
    const release = await holdOpen(
      database,
      `INSERT INTO notes (id, farm_id, animal_id, body, noted_on, registered_by, registered_at)
       VALUES ($1, $2, $3, 'Vacinada', '2026-07-12', $4, now())`,
      [randomUUID(), author.farmId, animal, author.userId],
    );

    const pending = useCase.execute(voidOf('animal', animal), contextOf(member));
    await waitUntilBlocked(database, 1);
    await release();
    const result = await pending;

    expect(result).toEqual({ status: 'rejected', code: 'HAS_LINKED_RECORDS' });
  });
});
