import { randomUUID } from 'node:crypto';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { UpdateAnimal } from '../src/modules/herd/application/use-cases/update-animal';
import { Database } from '../src/platform/database';
import { truncateAll } from './helpers/db';
import {
  anOperation,
  contextOf,
  insertCalving,
  insertInsemination,
  REGISTERED_AT,
  rowOf,
  rowsOf,
  soldOn,
  voidedBy,
} from './helpers/herd';
import { holdOpen, holdUndo, waitUntilBlocked } from './helpers/locks';
import { createMemoryLogger } from './helpers/memory-logger';
import { insertAnimal, insertMember, type Member } from './helpers/records';

describe('UpdateAnimal (integration)', () => {
  const database = new Database(
    process.env.DATABASE_URL ?? '',
    createMemoryLogger('silent').logger,
  );
  const useCase = new UpdateAnimal(database);
  let member: Member;
  let neighbor: Member;

  beforeEach(async () => {
    await truncateAll(database);
    member = await insertMember(database);
    neighbor = await insertMember(database);
  });
  afterAll(() => database.close());

  describe('changing', () => {
    it('changes only the given fields', async () => {
      const id = await insertAnimal(database, member, {
        name: 'Mimosa',
        ear_tag: '42',
        breed: 'Gir',
        born_on: '2020-02-03',
        father_name: 'Sultão',
      });
      const before = await rowOf(database, 'animals', id);
      const operation = anOperation('updateAnimal', { animalId: id, changes: { name: 'Estrela' } });

      const result = await useCase.execute(operation, contextOf(member));

      expect(result).toEqual({ status: 'applied', warnings: [] });
      expect(await rowOf(database, 'animals', id)).toEqual({ ...before, name: 'Estrela' });
    });

    it('clears what is given as null', async () => {
      const mother = await insertAnimal(database, member);
      const id = await insertAnimal(database, member, {
        name: 'Mimosa',
        ear_tag: '42',
        breed: 'Gir',
        born_on: '2020-02-03',
        mother_id: mother,
        father_name: 'Sultão',
      });
      const operation = anOperation('updateAnimal', {
        animalId: id,
        changes: {
          name: null,
          earTag: null,
          breed: null,
          bornOn: null,
          motherId: null,
          fatherName: null,
        },
      });

      const result = await useCase.execute(operation, contextOf(member));

      expect(result).toEqual({ status: 'applied', warnings: [] });
      expect(await rowOf(database, 'animals', id)).toMatchObject({
        name: null,
        ear_tag: null,
        breed: null,
        born_on: null,
        mother_id: null,
        father_name: null,
      });
    });

    it('changes every field at once', async () => {
      const mother = await insertAnimal(database, member);
      const id = await insertAnimal(database, member);
      const operation = anOperation('updateAnimal', {
        animalId: id,
        changes: {
          name: 'Trovão',
          earTag: '7',
          sex: 'M',
          breed: 'Nelore',
          bornOn: '2024-02-29',
          motherId: mother,
          fatherName: 'Sultão',
        },
      });

      const result = await useCase.execute(operation, contextOf(member));

      expect(result).toEqual({ status: 'applied', warnings: [] });
      expect(await rowOf(database, 'animals', id)).toMatchObject({
        name: 'Trovão',
        ear_tag: '7',
        sex: 'M',
        breed: 'Nelore',
        born_on: '2024-02-29',
        mother_id: mother,
        father_name: 'Sultão',
      });
    });

    it('changes an animal that left the farm and keeps its exit', async () => {
      const id = await insertAnimal(database, member, soldOn(member, '2026-06-01'));
      const operation = anOperation('updateAnimal', { animalId: id, changes: { name: 'Estrela' } });

      const result = await useCase.execute(operation, contextOf(member));

      expect(result).toEqual({ status: 'applied', warnings: [] });
      expect(await rowOf(database, 'animals', id)).toMatchObject({
        name: 'Estrela',
        left_on: '2026-06-01',
        exit_reason: 'sold',
      });
    });
  });

  describe('ear tag', () => {
    it('keeps the old tag and applies the rest when the new one is in use', async () => {
      await insertAnimal(database, member, { ear_tag: '42' });
      const id = await insertAnimal(database, member, { ear_tag: '7' });
      const operation = anOperation('updateAnimal', {
        animalId: id,
        changes: { name: 'Estrela', earTag: '42' },
      });

      const result = await useCase.execute(operation, contextOf(member));

      expect(result).toEqual({
        status: 'applied',
        warnings: [{ code: 'EAR_TAG_TAKEN', animalId: id }],
      });
      expect(await rowOf(database, 'animals', id)).toMatchObject({ name: 'Estrela', ear_tag: '7' });
    });

    it('accepts a tag that is in use on another farm', async () => {
      await insertAnimal(database, neighbor, { ear_tag: '42' });
      const id = await insertAnimal(database, member);
      const operation = anOperation('updateAnimal', { animalId: id, changes: { earTag: '42' } });

      const result = await useCase.execute(operation, contextOf(member));

      expect(result).toEqual({ status: 'applied', warnings: [] });
      expect(await rowOf(database, 'animals', id)).toMatchObject({ ear_tag: '42' });
    });
  });

  describe('refusing', () => {
    it.each([{ bornOn: '2026-10-21' }, { motherId: null }])(
      'refuses the change %o of an animal born in a recorded calving',
      async (changes) => {
        const mother = await insertAnimal(database, member);
        const calving = await insertCalving(database, member, mother);
        const id = await insertAnimal(database, member, {
          mother_id: mother,
          calving_id: calving,
          born_on: '2026-10-20',
        });
        const operation = anOperation('updateAnimal', { animalId: id, changes });

        const result = await useCase.execute(operation, contextOf(member));

        expect(result).toEqual({ status: 'rejected', code: 'BIRTH_FROM_CALVING' });
        expect(await rowOf(database, 'animals', id)).toMatchObject({
          born_on: '2026-10-20',
          mother_id: mother,
        });
      },
    );

    it('refuses another sex for an animal with breeding events', async () => {
      const id = await insertAnimal(database, member);
      await insertInsemination(database, member, id);
      const operation = anOperation('updateAnimal', { animalId: id, changes: { sex: 'M' } });

      const result = await useCase.execute(operation, contextOf(member));

      expect(result).toEqual({ status: 'rejected', code: 'HAS_LINKED_RECORDS' });
    });

    it('refuses another sex for an animal with offspring', async () => {
      const id = await insertAnimal(database, member);
      await insertAnimal(database, member, { mother_id: id });
      const operation = anOperation('updateAnimal', { animalId: id, changes: { sex: 'M' } });

      const result = await useCase.execute(operation, contextOf(member));

      expect(result).toEqual({ status: 'rejected', code: 'HAS_LINKED_RECORDS' });
    });

    it('accepts another sex when the only breeding event was undone', async () => {
      const id = await insertAnimal(database, member);
      await insertInsemination(database, member, id, voidedBy(member));
      const operation = anOperation('updateAnimal', { animalId: id, changes: { sex: 'M' } });

      const result = await useCase.execute(operation, contextOf(member));

      expect(result).toEqual({ status: 'applied', warnings: [] });
    });

    it('refuses the animal itself as its mother', async () => {
      const id = await insertAnimal(database, member);
      const operation = anOperation('updateAnimal', { animalId: id, changes: { motherId: id } });

      const result = await useCase.execute(operation, contextOf(member));

      expect(result).toEqual({ status: 'rejected', code: 'OWN_MOTHER' });
    });

    it('refuses its own calf as its mother', async () => {
      const id = await insertAnimal(database, member);
      const calf = await insertAnimal(database, member, { mother_id: id });
      const operation = anOperation('updateAnimal', { animalId: id, changes: { motherId: calf } });

      const result = await useCase.execute(operation, contextOf(member));

      expect(result).toEqual({ status: 'rejected', code: 'OWN_MOTHER' });
    });

    it('refuses a male mother', async () => {
      const id = await insertAnimal(database, member);
      const bull = await insertAnimal(database, member, { sex: 'M' });
      const operation = anOperation('updateAnimal', { animalId: id, changes: { motherId: bull } });

      const result = await useCase.execute(operation, contextOf(member));

      expect(result).toEqual({ status: 'rejected', code: 'NOT_FEMALE' });
    });

    it('refuses a birth after the animal left the farm', async () => {
      const id = await insertAnimal(database, member, soldOn(member, '2026-06-01'));
      const operation = anOperation('updateAnimal', {
        animalId: id,
        changes: { bornOn: '2026-06-02' },
      });

      const result = await useCase.execute(operation, contextOf(member));

      expect(result).toEqual({ status: 'rejected', code: 'DATE_OUT_OF_ORDER' });
    });
  });

  describe('finding', () => {
    it('does not bring back an animal that was undone', async () => {
      const id = await insertAnimal(database, member, { name: 'Mimosa', ...voidedBy(member) });
      const before = await rowOf(database, 'animals', id);
      const operation = anOperation('updateAnimal', { animalId: id, changes: { name: 'Estrela' } });

      const result = await useCase.execute(operation, contextOf(member));

      expect(result).toEqual({ status: 'rejected', code: 'RECORD_NOT_FOUND' });
      expect(await rowOf(database, 'animals', id)).toEqual(before);
    });

    it('does not find or change an animal of another farm', async () => {
      const id = await insertAnimal(database, neighbor, { name: 'Mimosa' });
      const operation = anOperation('updateAnimal', { animalId: id, changes: { name: 'Estrela' } });

      const result = await useCase.execute(operation, contextOf(member));

      expect(result).toEqual({ status: 'rejected', code: 'RECORD_NOT_FOUND' });
      expect(await rowOf(database, 'animals', id)).toMatchObject({ name: 'Mimosa' });
    });

    it('does not find a mother of another farm', async () => {
      const id = await insertAnimal(database, member);
      const strange = await insertAnimal(database, neighbor);
      const operation = anOperation('updateAnimal', {
        animalId: id,
        changes: { motherId: strange },
      });

      const result = await useCase.execute(operation, contextOf(member));

      expect(result).toEqual({ status: 'rejected', code: 'RECORD_NOT_FOUND' });
    });

    it('does not find a mother that does not exist', async () => {
      const id = await insertAnimal(database, member);
      const operation = anOperation('updateAnimal', {
        animalId: id,
        changes: { motherId: randomUUID() },
      });

      const result = await useCase.execute(operation, contextOf(member));

      expect(result).toEqual({ status: 'rejected', code: 'RECORD_NOT_FOUND' });
    });
  });

  it('keeps the changes of two phones to different fields of the same animal', async () => {
    const id = await insertAnimal(database, member);
    const release = await holdOpen(
      database,
      'SELECT id FROM animals WHERE farm_id = $1 AND id = $2 FOR UPDATE',
      [member.farmId, id],
    );
    const naming = anOperation('updateAnimal', { animalId: id, changes: { name: 'Estrela' } });
    const breeding = anOperation('updateAnimal', { animalId: id, changes: { breed: 'Gir' } });

    const first = useCase.execute(naming, contextOf(member));
    const second = useCase.execute(breeding, contextOf(member));
    await waitUntilBlocked(database, 2);
    await release();
    const results = await Promise.all([first, second]);

    expect(results.map(({ status }) => status)).toEqual(['applied', 'applied']);
    expect(await rowOf(database, 'animals', id)).toMatchObject({ name: 'Estrela', breed: 'Gir' });
  });

  it('waits for an operation on the current mother and sees its result', async () => {
    const mother = await insertAnimal(database, member);
    const id = await insertAnimal(database, member, { mother_id: mother });
    const release = await holdOpen(
      database,
      `UPDATE animals SET left_on = '2026-06-01', exit_reason = 'died', exit_registered_by = $3,
         exit_registered_at = $4 WHERE farm_id = $1 AND id = $2`,
      [member.farmId, mother, member.userId, REGISTERED_AT],
    );
    const operation = anOperation('updateAnimal', {
      animalId: id,
      changes: { bornOn: '2026-06-02' },
    });

    const pending = useCase.execute(operation, contextOf(member));
    await waitUntilBlocked(database, 1);
    await release();
    const result = await pending;

    expect(result).toEqual({ status: 'rejected', code: 'AFTER_EXIT' });
  });

  it('waits for the new mother to be undone by someone else and does not find it', async () => {
    const mother = await insertAnimal(database, member);
    const id = await insertAnimal(database, member);
    const release = await holdUndo(database, member, mother);
    const operation = anOperation('updateAnimal', { animalId: id, changes: { motherId: mother } });

    const pending = useCase.execute(operation, contextOf(member));
    await waitUntilBlocked(database, 1);
    await release();
    const result = await pending;

    expect(result).toEqual({ status: 'rejected', code: 'RECORD_NOT_FOUND' });
  });

  it('does not find a mother that was undone', async () => {
    const undone = await insertAnimal(database, member, voidedBy(member));
    const id = await insertAnimal(database, member);
    const operation = anOperation('updateAnimal', { animalId: id, changes: { motherId: undone } });

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'rejected', code: 'RECORD_NOT_FOUND' });
  });

  it('locks a mother given by someone else while it waited', async () => {
    const mother = await insertAnimal(database, member);
    const id = await insertAnimal(database, member);
    const giveMother = await holdOpen(
      database,
      'UPDATE animals SET mother_id = $3 WHERE farm_id = $1 AND id = $2',
      [member.farmId, id, mother],
    );
    const operation = anOperation('updateAnimal', {
      animalId: id,
      changes: { bornOn: '2026-06-02' },
    });

    const pending = useCase.execute(operation, contextOf(member));
    await waitUntilBlocked(database, 1);
    const exitMother = await holdOpen(
      database,
      `UPDATE animals SET left_on = '2026-06-01', exit_reason = 'died', exit_registered_by = $3,
         exit_registered_at = $4 WHERE farm_id = $1 AND id = $2`,
      [member.farmId, mother, member.userId, REGISTERED_AT],
    );
    await giveMother();
    await waitUntilBlocked(database, 1);
    await exitMother();
    const result = await pending;

    expect(result).toEqual({ status: 'rejected', code: 'AFTER_EXIT' });
  });

  it('waits for a change of the mother without a deadlock', async () => {
    const mother = await insertAnimal(database, member);
    const id = await insertAnimal(database, member);
    const giveMother = await holdOpen(
      database,
      'UPDATE animals SET mother_id = $3 WHERE farm_id = $1 AND id = $2',
      [member.farmId, id, mother],
    );
    const rename = anOperation('updateAnimal', { animalId: id, changes: { name: 'Estrela' } });
    const sentAgain = anOperation('updateAnimal', { animalId: id, changes: { motherId: mother } });

    const renaming = useCase.execute(rename, contextOf(member));
    await waitUntilBlocked(database, 1);
    const givingAgain = useCase.execute(sentAgain, contextOf(member));
    await waitUntilBlocked(database, 2);
    await giveMother();
    const results = await Promise.all([renaming, givingAgain]);

    const applied = { status: 'applied', warnings: [] };
    expect(results).toEqual([applied, applied]);
    expect(await rowOf(database, 'animals', id)).toMatchObject({
      name: 'Estrela',
      mother_id: mother,
    });
  });

  it('keeps one outcome when it had to start over', async () => {
    const mother = await insertAnimal(database, member);
    const id = await insertAnimal(database, member);
    const giveMother = await holdOpen(
      database,
      'UPDATE animals SET mother_id = $3 WHERE farm_id = $1 AND id = $2',
      [member.farmId, id, mother],
    );
    const rename = anOperation('updateAnimal', { animalId: id, changes: { name: 'Estrela' } });

    const renaming = useCase.execute(rename, contextOf(member));
    await waitUntilBlocked(database, 1);
    await giveMother();
    const result = await renaming;

    expect(result).toEqual({ status: 'applied', warnings: [] });
    expect(await rowsOf(database, 'processed_operations')).toMatchObject([
      { id: rename.id, outcome: result },
    ]);
  });

  it('gives up without saving when the mother changes at every attempt', async () => {
    const id = await insertAnimal(database, member, { name: 'Mimosa' });
    const giveNewMother = async () => {
      const mother = await insertAnimal(database, member);
      const give = await holdOpen(
        database,
        'UPDATE animals SET mother_id = $3 WHERE farm_id = $1 AND id = $2',
        [member.farmId, id, mother],
      );
      const release = await holdOpen(
        database,
        'SELECT id FROM animals WHERE farm_id = $1 AND id = $2 FOR NO KEY UPDATE',
        [member.farmId, mother],
      );
      return { give, release };
    };
    const operation = anOperation('updateAnimal', { animalId: id, changes: { name: 'Estrela' } });
    const first = await giveNewMother();

    const pending = useCase.execute(operation, contextOf(member));
    const refused = expect(pending).rejects.toThrow('kept changing');
    await waitUntilBlocked(database, 1);
    await first.give();
    const second = await giveNewMother();
    await first.release();
    await waitUntilBlocked(database, 1);
    await second.give();
    const third = await giveNewMother();
    await second.release();
    await waitUntilBlocked(database, 1);
    await third.give();

    await refused;
    expect(await rowOf(database, 'animals', id)).toMatchObject({ name: 'Mimosa' });
  });
});
