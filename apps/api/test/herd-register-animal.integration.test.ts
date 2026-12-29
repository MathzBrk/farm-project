import { randomUUID } from 'node:crypto';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { RegisterAnimal } from '../src/modules/herd/application/use-cases/register-animal';
import { Database } from '../src/platform/database';
import { truncateAll } from './helpers/db';
import {
  aNewAnimal,
  anOperation,
  contextOf,
  insertCalving,
  REGISTERED_AT,
  rowOf,
  rowsOf,
  soldOn,
  TODAY,
  voidedBy,
} from './helpers/herd';
import { holdOpen, waitUntilBlocked } from './helpers/locks';
import { createMemoryLogger } from './helpers/memory-logger';
import { insertAnimal, insertMember, type Member } from './helpers/records';

describe('RegisterAnimal (integration)', () => {
  const database = new Database(
    process.env.DATABASE_URL ?? '',
    createMemoryLogger('silent').logger,
  );
  const useCase = new RegisterAnimal(database);
  let member: Member;
  let neighbor: Member;

  beforeEach(async () => {
    await truncateAll(database);
    member = await insertMember(database);
    neighbor = await insertMember(database);
  });
  afterAll(() => database.close());

  const earTagTaken = (animalId: string) => ({ code: 'EAR_TAG_TAKEN', animalId });

  describe('saving', () => {
    it('saves an animal when only the sex is known', async () => {
      const data = aNewAnimal({ sex: 'M' });

      const result = await useCase.execute(anOperation('registerAnimal', data), contextOf(member));

      expect(result).toEqual({ status: 'applied', warnings: [] });
      expect(await rowOf(database, 'animals', data.animalId)).toMatchObject({
        farm_id: member.farmId,
        sex: 'M',
        name: null,
        ear_tag: null,
        born_on: null,
        mother_id: null,
        voided_at: null,
      });
    });

    it('saves everything that is known, without the spaces around it', async () => {
      const mother = await insertAnimal(database, member);
      const data = aNewAnimal({
        name: ' Estrela ',
        earTag: ' 42 ',
        breed: 'Gir',
        bornOn: '2024-03-01',
        motherId: mother,
        fatherName: 'Sultão',
      });

      const result = await useCase.execute(anOperation('registerAnimal', data), contextOf(member));

      expect(result).toEqual({ status: 'applied', warnings: [] });
      expect(await rowOf(database, 'animals', data.animalId)).toMatchObject({
        name: 'Estrela',
        ear_tag: '42',
        breed: 'Gir',
        born_on: '2024-03-01',
        mother_id: mother,
        father_name: 'Sultão',
      });
    });

    it('keeps the person of the session and the time of the phone, even with a wrong clock', async () => {
      const data = aNewAnimal();
      const operation = anOperation('registerAnimal', data, '2031-05-06T07:08:09.010Z');

      await useCase.execute(operation, contextOf(member));

      const animal = await rowOf(database, 'animals', data.animalId);
      expect(animal.registered_by).toBe(member.userId);
      expect(new Date(String(animal.registered_at)).toISOString()).toBe('2031-05-06T07:08:09.010Z');
    });

    it('saves a calf of a recorded calving', async () => {
      const mother = await insertAnimal(database, member);
      const calving = await insertCalving(database, member, mother, { occurred_on: '2026-10-20' });
      const data = aNewAnimal({ motherId: mother, calvingId: calving, bornOn: '2026-10-20' });

      const result = await useCase.execute(anOperation('registerAnimal', data), contextOf(member));

      expect(result).toEqual({ status: 'applied', warnings: [] });
      expect(await rowOf(database, 'animals', data.animalId)).toMatchObject({
        calving_id: calving,
      });
    });

    it('accepts a birth before the mother left the farm', async () => {
      const mother = await insertAnimal(database, member, soldOn(member, '2026-06-01'));
      const data = aNewAnimal({ motherId: mother, bornOn: '2026-05-31' });

      const result = await useCase.execute(anOperation('registerAnimal', data), contextOf(member));

      expect(result).toEqual({ status: 'applied', warnings: [] });
    });
  });

  describe('refusing', () => {
    it.each([
      ['a male mother', { sex: 'M' }, { bornOn: '2026-01-01' }, 'NOT_FEMALE'],
      ['a birth in the future', {}, { bornOn: '2026-12-27' }, 'DATE_IN_FUTURE'],
      [
        'a birth before the birth of the mother',
        { born_on: '2025-01-01' },
        { bornOn: '2024-12-31' },
        'DATE_OUT_OF_ORDER',
      ],
    ])('refuses %s and saves nothing', async (_case, motherRow, birth, code) => {
      const mother = await insertAnimal(database, member, motherRow);
      const data = aNewAnimal({ motherId: mother, ...birth });

      const result = await useCase.execute(anOperation('registerAnimal', data), contextOf(member));

      expect(result).toEqual({ status: 'rejected', code });
      expect(await rowsOf(database, 'animals')).toHaveLength(1);
    });

    it('uses the date of the request as today', async () => {
      const data = aNewAnimal({ bornOn: TODAY });

      const result = await useCase.execute(anOperation('registerAnimal', data), {
        ...contextOf(member),
        today: '2026-12-25',
      });

      expect(result).toEqual({ status: 'rejected', code: 'DATE_IN_FUTURE' });
    });

    it('refuses a birth after the mother left the farm', async () => {
      const mother = await insertAnimal(database, member, soldOn(member, '2026-06-01'));
      const data = aNewAnimal({ motherId: mother, bornOn: '2026-06-02' });

      const result = await useCase.execute(anOperation('registerAnimal', data), contextOf(member));

      expect(result).toEqual({ status: 'rejected', code: 'AFTER_EXIT' });
    });

    it('refuses a calving of another cow', async () => {
      const mother = await insertAnimal(database, member);
      const calving = await insertCalving(database, member, await insertAnimal(database, member));
      const data = aNewAnimal({ motherId: mother, calvingId: calving, bornOn: '2026-10-20' });

      const result = await useCase.execute(anOperation('registerAnimal', data), contextOf(member));

      expect(result).toEqual({ status: 'rejected', code: 'DIFFERENT_COW' });
    });

    it('refuses a birth date other than the one of the calving', async () => {
      const mother = await insertAnimal(database, member);
      const calving = await insertCalving(database, member, mother, { occurred_on: '2026-10-20' });
      const data = aNewAnimal({ motherId: mother, calvingId: calving, bornOn: '2026-10-21' });

      const result = await useCase.execute(anOperation('registerAnimal', data), contextOf(member));

      expect(result).toEqual({ status: 'rejected', code: 'DATE_OUT_OF_ORDER' });
    });

    it('does not find a mother that does not exist', async () => {
      const data = aNewAnimal({ motherId: randomUUID() });

      const result = await useCase.execute(anOperation('registerAnimal', data), contextOf(member));

      expect(result).toEqual({ status: 'rejected', code: 'RECORD_NOT_FOUND' });
    });

    it('does not find a mother that was undone', async () => {
      const mother = await insertAnimal(database, member, voidedBy(member));
      const data = aNewAnimal({ motherId: mother });

      const result = await useCase.execute(anOperation('registerAnimal', data), contextOf(member));

      expect(result).toEqual({ status: 'rejected', code: 'RECORD_NOT_FOUND' });
    });

    it('does not find a mother of another farm', async () => {
      const mother = await insertAnimal(database, neighbor);
      const data = aNewAnimal({ motherId: mother });

      const result = await useCase.execute(anOperation('registerAnimal', data), contextOf(member));

      expect(result).toEqual({ status: 'rejected', code: 'RECORD_NOT_FOUND' });
    });

    it('does not find a calving that was undone', async () => {
      const mother = await insertAnimal(database, member);
      const calving = await insertCalving(database, member, mother, voidedBy(member));
      const data = aNewAnimal({ motherId: mother, calvingId: calving, bornOn: '2026-10-20' });

      const result = await useCase.execute(anOperation('registerAnimal', data), contextOf(member));

      expect(result).toEqual({ status: 'rejected', code: 'RECORD_NOT_FOUND' });
    });

    it('does not find a calving of another farm', async () => {
      const mother = await insertAnimal(database, member);
      const strange = await insertCalving(
        database,
        neighbor,
        await insertAnimal(database, neighbor),
      );
      const data = aNewAnimal({ motherId: mother, calvingId: strange, bornOn: '2026-10-20' });

      const result = await useCase.execute(anOperation('registerAnimal', data), contextOf(member));

      expect(result).toEqual({ status: 'rejected', code: 'RECORD_NOT_FOUND' });
    });
  });

  describe('sending again', () => {
    it('applies the same animal again without changing it or checking it', async () => {
      const saved = await insertAnimal(database, member, { name: 'Mimosa' });
      const data = aNewAnimal({ animalId: saved, name: 'Outra', motherId: randomUUID() });

      const result = await useCase.execute(anOperation('registerAnimal', data), contextOf(member));

      expect(result).toEqual({ status: 'applied', warnings: [] });
      expect(await rowsOf(database, 'animals')).toMatchObject([{ id: saved, name: 'Mimosa' }]);
    });

    it('does not bring back an animal that was undone', async () => {
      const saved = await insertAnimal(database, member, voidedBy(member));
      const data = aNewAnimal({ animalId: saved });

      const result = await useCase.execute(anOperation('registerAnimal', data), contextOf(member));

      expect(result).toEqual({ status: 'applied', warnings: [] });
      expect(await rowOf(database, 'animals', saved)).toMatchObject({ voided_by: member.userId });
    });

    it('refuses an id already used on another farm, without changing that animal', async () => {
      const strange = await insertAnimal(database, neighbor, { name: 'Mimosa', ear_tag: '42' });
      const data = aNewAnimal({ animalId: strange, name: 'Outra', earTag: '42' });

      const result = await useCase.execute(anOperation('registerAnimal', data), contextOf(member));

      expect(result).toEqual({ status: 'rejected', code: 'INVALID_OPERATION' });
      expect(await rowsOf(database, 'animals')).toMatchObject([
        { id: strange, farm_id: neighbor.farmId, name: 'Mimosa' },
      ]);
    });

    it('saves one animal when the same operation arrives twice at once', async () => {
      const data = aNewAnimal({ earTag: '42' });
      const operation = anOperation('registerAnimal', data);
      const release = await holdOpen(database, 'LOCK TABLE animals IN SHARE MODE');

      const first = useCase.execute(operation, contextOf(member));
      const second = useCase.execute(operation, contextOf(member));
      await waitUntilBlocked(database, 2);
      await release();
      const results = await Promise.all([first, second]);

      expect(results).toEqual([
        { status: 'applied', warnings: [] },
        { status: 'applied', warnings: [] },
      ]);
      expect(await rowsOf(database, 'animals')).toMatchObject([
        { id: data.animalId, ear_tag: '42' },
      ]);
    });

    it('saves one animal when two operations with the same animal arrive at once', async () => {
      const data = aNewAnimal({ earTag: '42' });
      const release = await holdOpen(database, 'LOCK TABLE animals IN SHARE MODE');

      const first = useCase.execute(anOperation('registerAnimal', data), contextOf(member));
      const second = useCase.execute(anOperation('registerAnimal', data), contextOf(member));
      await waitUntilBlocked(database, 2);
      await release();
      const results = await Promise.all([first, second]);

      const applied = { status: 'applied', warnings: [] };
      expect(results).toEqual([applied, applied]);
      expect(await rowsOf(database, 'animals')).toMatchObject([{ id: data.animalId }]);
    });
  });

  describe('ear tag', () => {
    it('saves the animal without a tag that is in use on the farm', async () => {
      await insertAnimal(database, member, { ear_tag: '42' });
      const data = aNewAnimal({ name: 'Estrela', earTag: '42' });

      const result = await useCase.execute(anOperation('registerAnimal', data), contextOf(member));

      expect(result).toEqual({ status: 'applied', warnings: [earTagTaken(data.animalId)] });
      expect(await rowOf(database, 'animals', data.animalId)).toMatchObject({
        name: 'Estrela',
        ear_tag: null,
      });
    });

    it('reuses the tag of an animal that left the farm', async () => {
      await insertAnimal(database, member, { ear_tag: '42', ...soldOn(member, '2026-06-01') });
      const data = aNewAnimal({ earTag: '42' });

      const result = await useCase.execute(anOperation('registerAnimal', data), contextOf(member));

      expect(result).toEqual({ status: 'applied', warnings: [] });
      expect(await rowOf(database, 'animals', data.animalId)).toMatchObject({ ear_tag: '42' });
    });

    it('reuses the tag of an animal that was undone', async () => {
      await insertAnimal(database, member, { ear_tag: '42', ...voidedBy(member) });
      const data = aNewAnimal({ earTag: '42' });

      const result = await useCase.execute(anOperation('registerAnimal', data), contextOf(member));

      expect(result).toEqual({ status: 'applied', warnings: [] });
      expect(await rowOf(database, 'animals', data.animalId)).toMatchObject({ ear_tag: '42' });
    });

    it('accepts a tag that is in use on another farm', async () => {
      await insertAnimal(database, neighbor, { ear_tag: '42' });
      const data = aNewAnimal({ earTag: '42' });

      const result = await useCase.execute(anOperation('registerAnimal', data), contextOf(member));

      expect(result).toEqual({ status: 'applied', warnings: [] });
    });

    it('gives the tag to only one of two animals registered at once', async () => {
      const one = aNewAnimal({ earTag: '42' });
      const other = aNewAnimal({ earTag: '42' });
      const release = await holdOpen(database, 'LOCK TABLE animals IN SHARE MODE');

      const first = useCase.execute(anOperation('registerAnimal', one), contextOf(member));
      const second = useCase.execute(anOperation('registerAnimal', other), contextOf(member));
      await waitUntilBlocked(database, 2);
      await release();
      const results = await Promise.all([first, second]);

      const animals = await rowsOf(database, 'animals');
      const untagged = animals.find(({ ear_tag: tag }) => tag === null);
      expect(animals.map(({ ear_tag: tag }) => tag).toSorted()).toEqual(['42', null]);
      expect(results).toContainEqual({ status: 'applied', warnings: [] });
      expect(results).toContainEqual({
        status: 'applied',
        warnings: [earTagTaken(String(untagged?.id))],
      });
    });
  });

  it('waits for another operation on the mother and sees its result', async () => {
    const mother = await insertAnimal(database, member);
    const data = aNewAnimal({ motherId: mother, bornOn: '2026-06-02' });
    const release = await holdOpen(
      database,
      `UPDATE animals SET left_on = '2026-06-01', exit_reason = 'died', exit_registered_by = $3,
         exit_registered_at = $4 WHERE farm_id = $1 AND id = $2`,
      [member.farmId, mother, member.userId, REGISTERED_AT],
    );

    const pending = useCase.execute(anOperation('registerAnimal', data), contextOf(member));
    await waitUntilBlocked(database, 1);
    await release();
    const result = await pending;

    expect(result).toEqual({ status: 'rejected', code: 'AFTER_EXIT' });
  });
});
