import { randomUUID } from 'node:crypto';

import type { SyncOperation } from '@family-herd/contracts/sync';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { RegisterCalving } from '../src/modules/herd/application/use-cases/register-calving';
import { Database } from '../src/platform/database';
import { truncateAll } from './helpers/db';
import {
  aNewCalf,
  anOperation,
  contextOf,
  insertCalving,
  insertInsemination,
  insertPregnancy,
  REGISTERED_AT,
  rowOf,
  rowsOf,
  soldOn,
  voidedBy,
} from './helpers/herd';
import { holdOpen, waitUntilBlocked } from './helpers/locks';
import { createMemoryLogger } from './helpers/memory-logger';
import { insertAnimal, insertMember, type Member } from './helpers/records';

type NewCalving = Extract<SyncOperation, { type: 'registerCalving' }>['data'];

describe('RegisterCalving (integration)', () => {
  const database = new Database(
    process.env.DATABASE_URL ?? '',
    createMemoryLogger('silent').logger,
  );
  const useCase = new RegisterCalving(database);
  let member: Member;
  let neighbor: Member;
  let cow: string;

  beforeEach(async () => {
    await truncateAll(database);
    member = await insertMember(database);
    neighbor = await insertMember(database);
    cow = await insertAnimal(database, member);
  });
  afterAll(() => database.close());

  const aNewCalving = (data: Partial<NewCalving> = {}): NewCalving => ({
    calvingId: randomUUID(),
    cowId: cow,
    inseminationId: null,
    occurredOn: '2026-10-20',
    stillbornCount: 0,
    fatherName: null,
    calves: [aNewCalf()],
    ...data,
  });
  const earTagTaken = (animalId: string) => ({ code: 'EAR_TAG_TAKEN', animalId });

  describe('saving', () => {
    it('saves the calving and its calf with the author and the time', async () => {
      const calf = aNewCalf({ name: 'Estrela', earTag: '42', sex: 'M', breed: 'Gir' });
      const data = aNewCalving({ calves: [calf] });
      const operation = anOperation('registerCalving', data);

      const result = await useCase.execute(operation, contextOf(member));

      const calving = await rowOf(database, 'calvings', data.calvingId);
      expect(result).toEqual({ status: 'applied', warnings: [] });
      expect(calving).toMatchObject({
        farm_id: member.farmId,
        animal_id: cow,
        insemination_id: null,
        occurred_on: '2026-10-20',
        stillborn_count: 0,
        registered_by: member.userId,
      });
      expect(new Date(String(calving.registered_at)).toISOString()).toBe(REGISTERED_AT);
      expect(await rowOf(database, 'animals', calf.animalId)).toMatchObject({
        farm_id: member.farmId,
        name: 'Estrela',
        ear_tag: '42',
        sex: 'M',
        breed: 'Gir',
        born_on: '2026-10-20',
        mother_id: cow,
        calving_id: data.calvingId,
        registered_by: member.userId,
      });
    });

    it('saves twins as two animals', async () => {
      const twins = [aNewCalf({ sex: 'F' }), aNewCalf({ sex: 'M' })];
      const data = aNewCalving({ calves: twins });
      const operation = anOperation('registerCalving', data);

      const result = await useCase.execute(operation, contextOf(member));

      expect(result).toEqual({ status: 'applied', warnings: [] });
      expect(await rowsOf(database, 'animals')).toHaveLength(3);
      for (const { animalId } of twins) {
        expect(await rowOf(database, 'animals', animalId)).toMatchObject({
          calving_id: data.calvingId,
          mother_id: cow,
        });
      }
    });

    it.each([
      ['only stillborn calves', 2],
      ['no known calf', 0],
    ])('saves a calving with %s', async (_case, stillbornCount) => {
      const data = aNewCalving({ calves: [], stillbornCount });
      const operation = anOperation('registerCalving', data);

      const result = await useCase.execute(operation, contextOf(member));

      expect(result).toEqual({ status: 'applied', warnings: [] });
      expect(await rowOf(database, 'calvings', data.calvingId)).toMatchObject({
        stillborn_count: stillbornCount,
      });
      expect(await rowsOf(database, 'animals')).toHaveLength(1);
    });

    it('leaves the father in the insemination when there is one', async () => {
      const insemination = await insertInsemination(database, member, cow, {
        father_name: 'Sultão',
      });
      const calf = aNewCalf();
      const data = aNewCalving({
        inseminationId: insemination,
        fatherName: 'Trovão',
        calves: [calf],
      });
      const operation = anOperation('registerCalving', data);

      const result = await useCase.execute(operation, contextOf(member));

      expect(result).toEqual({ status: 'applied', warnings: [] });
      expect(await rowOf(database, 'calvings', data.calvingId)).toMatchObject({
        insemination_id: insemination,
      });
      expect(await rowOf(database, 'animals', calf.animalId)).toMatchObject({ father_name: null });
    });

    it('gives the father to the calves when there is no insemination', async () => {
      const calf = aNewCalf();
      const data = aNewCalving({ fatherName: 'Trovão', calves: [calf] });
      const operation = anOperation('registerCalving', data);

      const result = await useCase.execute(operation, contextOf(member));

      expect(result).toEqual({ status: 'applied', warnings: [] });
      expect(await rowOf(database, 'animals', calf.animalId)).toMatchObject({
        father_name: 'Trovão',
      });
    });
  });

  describe('ear tags', () => {
    it('saves a calf without a tag that is in use on the farm', async () => {
      await insertAnimal(database, member, { ear_tag: '42' });
      const calf = aNewCalf({ earTag: '42' });
      const operation = anOperation('registerCalving', aNewCalving({ calves: [calf] }));

      const result = await useCase.execute(operation, contextOf(member));

      expect(result).toEqual({ status: 'applied', warnings: [earTagTaken(calf.animalId)] });
      expect(await rowOf(database, 'animals', calf.animalId)).toMatchObject({ ear_tag: null });
    });

    it('gives a tag repeated on both twins only to the first', async () => {
      const [first, second] = [aNewCalf({ earTag: '42' }), aNewCalf({ earTag: '42' })];
      const operation = anOperation('registerCalving', aNewCalving({ calves: [first, second] }));

      const result = await useCase.execute(operation, contextOf(member));

      expect(result).toEqual({ status: 'applied', warnings: [earTagTaken(second.animalId)] });
      expect(await rowOf(database, 'animals', first.animalId)).toMatchObject({ ear_tag: '42' });
      expect(await rowOf(database, 'animals', second.animalId)).toMatchObject({ ear_tag: null });
    });

    it('warns once for each calf whose tag is in use', async () => {
      await insertAnimal(database, member, { ear_tag: '42' });
      const [first, second] = [aNewCalf({ earTag: '42' }), aNewCalf({ earTag: '42' })];
      const operation = anOperation('registerCalving', aNewCalving({ calves: [first, second] }));

      const result = await useCase.execute(operation, contextOf(member));

      expect(result).toEqual({
        status: 'applied',
        warnings: [earTagTaken(first.animalId), earTagTaken(second.animalId)],
      });
    });

    it('accepts a tag that is in use on another farm', async () => {
      await insertAnimal(database, neighbor, { ear_tag: '42' });
      const calves = [aNewCalf({ earTag: '42' })];
      const operation = anOperation('registerCalving', aNewCalving({ calves }));

      const result = await useCase.execute(operation, contextOf(member));

      expect(result).toEqual({ status: 'applied', warnings: [] });
    });
  });

  describe('refusing', () => {
    it('saves neither the calving nor the first calf when the second cannot be saved', async () => {
      const strange = await insertAnimal(database, neighbor);
      const calves = [aNewCalf(), aNewCalf({ animalId: strange })];
      const before = await rowsOf(database, 'animals');
      const operation = anOperation('registerCalving', aNewCalving({ calves }));

      const result = await useCase.execute(operation, contextOf(member));

      expect(result).toEqual({ status: 'rejected', code: 'INVALID_OPERATION' });
      expect(await rowsOf(database, 'calvings')).toEqual([]);
      expect(await rowsOf(database, 'animals')).toEqual(before);
    });

    it('refuses an id already used on another farm', async () => {
      const strange = await insertAnimal(database, neighbor);
      const id = await insertCalving(database, neighbor, strange);
      const before = await rowsOf(database, 'animals');
      const operation = anOperation('registerCalving', aNewCalving({ calvingId: id }));

      const result = await useCase.execute(operation, contextOf(member));

      expect(result).toEqual({ status: 'rejected', code: 'INVALID_OPERATION' });
      expect(await rowsOf(database, 'animals')).toEqual(before);
    });

    it('refuses a calving before its pregnancy', async () => {
      const insemination = await insertInsemination(database, member, cow);
      await insertPregnancy(database, member, insemination, { confirmed_on: '2026-10-21' });
      const data = aNewCalving({ inseminationId: insemination, occurredOn: '2026-10-20' });
      const operation = anOperation('registerCalving', data);

      const result = await useCase.execute(operation, contextOf(member));

      expect(result).toEqual({ status: 'rejected', code: 'DATE_OUT_OF_ORDER' });
      expect(await rowsOf(database, 'calvings')).toEqual([]);
      expect(await rowsOf(database, 'animals')).toHaveLength(1);
    });

    it('refuses a calving after the cow left the farm', async () => {
      const sold = await insertAnimal(database, member, soldOn(member, '2026-10-19'));
      const operation = anOperation('registerCalving', aNewCalving({ cowId: sold }));

      const result = await useCase.execute(operation, contextOf(member));

      expect(result).toEqual({ status: 'rejected', code: 'AFTER_EXIT' });
    });

    it('refuses an insemination of another cow', async () => {
      const other = await insertAnimal(database, member);
      const insemination = await insertInsemination(database, member, other);
      const data = aNewCalving({ inseminationId: insemination });
      const operation = anOperation('registerCalving', data);

      const result = await useCase.execute(operation, contextOf(member));

      expect(result).toEqual({ status: 'rejected', code: 'DIFFERENT_COW' });
    });

    it('does not find an insemination that was undone', async () => {
      const undone = await insertInsemination(database, member, cow, voidedBy(member));
      const data = aNewCalving({ inseminationId: undone });
      const operation = anOperation('registerCalving', data);

      const result = await useCase.execute(operation, contextOf(member));

      expect(result).toEqual({ status: 'rejected', code: 'RECORD_NOT_FOUND' });
    });

    it('does not find an insemination of another farm', async () => {
      const strangeCow = await insertAnimal(database, neighbor);
      const strange = await insertInsemination(database, neighbor, strangeCow);
      const data = aNewCalving({ inseminationId: strange });
      const operation = anOperation('registerCalving', data);

      const result = await useCase.execute(operation, contextOf(member));

      expect(result).toEqual({ status: 'rejected', code: 'RECORD_NOT_FOUND' });
    });

    it('does not find a cow of another farm', async () => {
      const strange = await insertAnimal(database, neighbor);
      const operation = anOperation('registerCalving', aNewCalving({ cowId: strange }));

      const result = await useCase.execute(operation, contextOf(member));

      expect(result).toEqual({ status: 'rejected', code: 'RECORD_NOT_FOUND' });
      expect(await rowsOf(database, 'calvings')).toEqual([]);
    });
  });

  describe('sending again', () => {
    it('does not bring back a calving and calves that were undone', async () => {
      const id = await insertCalving(database, member, cow, voidedBy(member));
      const calf = await insertAnimal(database, member, {
        mother_id: cow,
        calving_id: id,
        ...voidedBy(member),
      });
      const before = await rowsOf(database, 'animals');
      const data = aNewCalving({ calvingId: id, calves: [aNewCalf({ animalId: calf })] });
      const operation = anOperation('registerCalving', data);

      const result = await useCase.execute(operation, contextOf(member));

      expect(result).toEqual({ status: 'applied', warnings: [] });
      expect(await rowsOf(database, 'animals')).toEqual(before);
    });

    it('does not bring back only the calf that was undone', async () => {
      const id = await insertCalving(database, member, cow);
      const calf = await insertAnimal(database, member, {
        mother_id: cow,
        calving_id: id,
        ...voidedBy(member),
      });
      const data = aNewCalving({ calvingId: id, calves: [aNewCalf({ animalId: calf })] });
      const operation = anOperation('registerCalving', data);

      const result = await useCase.execute(operation, contextOf(member));

      expect(result).toEqual({ status: 'applied', warnings: [] });
      expect(await rowOf(database, 'animals', calf)).toMatchObject({ voided_by: member.userId });
    });

    it('saves the twins once when the same operation arrives twice at once', async () => {
      const calves = [aNewCalf({ earTag: '1' }), aNewCalf({ earTag: '2' })];
      const operation = anOperation('registerCalving', aNewCalving({ calves }));
      const release = await holdOpen(
        database,
        'SELECT id FROM animals WHERE farm_id = $1 AND id = $2 FOR UPDATE',
        [member.farmId, cow],
      );

      const first = useCase.execute(operation, contextOf(member));
      const second = useCase.execute(operation, contextOf(member));
      await waitUntilBlocked(database, 2);
      await release();
      const results = await Promise.all([first, second]);

      expect(results).toEqual([
        { status: 'applied', warnings: [] },
        { status: 'applied', warnings: [] },
      ]);
      expect(await rowsOf(database, 'calvings')).toHaveLength(1);
      expect(await rowsOf(database, 'animals')).toHaveLength(3);
    });
  });

  it('does not find a cow that was undone', async () => {
    const undone = await insertAnimal(database, member, voidedBy(member));
    const operation = anOperation('registerCalving', aNewCalving({ cowId: undone }));

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'rejected', code: 'RECORD_NOT_FOUND' });
  });
});
