import { randomUUID } from 'node:crypto';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { RegisterExit } from '../src/modules/herd/application/use-cases/register-exit';
import { UndoExit } from '../src/modules/herd/application/use-cases/undo-exit';
import { Database } from '../src/platform/database';
import { truncateAll } from './helpers/db';
import {
  anOperation,
  contextOf,
  insertCalving,
  insertInsemination,
  REGISTERED_AT,
  rowOf,
  soldOn,
  voidedBy,
} from './helpers/herd';
import { holdOpen, holdUndo, waitUntilBlocked } from './helpers/locks';
import { createMemoryLogger } from './helpers/memory-logger';
import { insertAnimal, insertMember, type Member } from './helpers/records';

const database = new Database(process.env.DATABASE_URL ?? '', createMemoryLogger('silent').logger);
let member: Member;
let neighbor: Member;

beforeEach(async () => {
  await truncateAll(database);
  member = await insertMember(database);
  neighbor = await insertMember(database);
});
afterAll(() => database.close());

const died = (animalId: string, leftOn = '2026-06-01') => ({
  animalId,
  leftOn,
  reason: 'died' as const,
  deathCause: null,
});

describe('RegisterExit (integration)', () => {
  const useCase = new RegisterExit(database);

  it('saves a sale with its price, buyer, author and time', async () => {
    const id = await insertAnimal(database, member);
    const operation = anOperation('registerExit', {
      animalId: id,
      leftOn: '2026-06-01',
      reason: 'sold',
      salePriceInCents: 350_005,
      buyer: ' João ',
    });

    const result = await useCase.execute(operation, contextOf(member));

    const animal = await rowOf(database, 'animals', id);
    expect(result).toEqual({ status: 'applied', warnings: [] });
    expect(animal).toMatchObject({
      left_on: '2026-06-01',
      exit_reason: 'sold',
      sale_price: 3500.05,
      buyer: 'João',
      death_cause: null,
      exit_registered_by: member.userId,
    });
    expect(new Date(String(animal.exit_registered_at)).toISOString()).toBe(REGISTERED_AT);
  });

  it('saves the largest price the contract accepts', async () => {
    const id = await insertAnimal(database, member);
    const operation = anOperation('registerExit', {
      animalId: id,
      leftOn: '2026-06-01',
      reason: 'sold',
      salePriceInCents: 999_999_999_999,
      buyer: null,
    });

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'applied', warnings: [] });
    expect(await rowOf(database, 'animals', id)).toMatchObject({ sale_price: 9_999_999_999.99 });
  });

  it('saves a sale without price and buyer', async () => {
    const id = await insertAnimal(database, member);
    const operation = anOperation('registerExit', {
      animalId: id,
      leftOn: '2026-06-01',
      reason: 'sold',
      salePriceInCents: null,
      buyer: null,
    });

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'applied', warnings: [] });
    expect(await rowOf(database, 'animals', id)).toMatchObject({
      exit_reason: 'sold',
      sale_price: null,
      buyer: null,
    });
  });

  it.each([
    ['with', 'Raio'],
    ['without', null],
  ])('saves a death %s its cause', async (_case, deathCause) => {
    const id = await insertAnimal(database, member);
    const operation = anOperation('registerExit', { ...died(id), deathCause });

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'applied', warnings: [] });
    expect(await rowOf(database, 'animals', id)).toMatchObject({
      exit_reason: 'died',
      death_cause: deathCause,
      sale_price: null,
    });
  });

  it('applies the same exit again without changing it', async () => {
    const id = await insertAnimal(database, member, {
      ...soldOn(member, '2026-06-01'),
      exit_registered_at: REGISTERED_AT,
    });
    const before = await rowOf(database, 'animals', id);

    const result = await useCase.execute(
      anOperation('registerExit', died(id, '2026-07-01'), REGISTERED_AT),
      contextOf(member),
    );

    expect(result).toEqual({ status: 'applied', warnings: [] });
    expect(await rowOf(database, 'animals', id)).toEqual(before);
  });

  it('refuses a second exit', async () => {
    const id = await insertAnimal(database, member, soldOn(member, '2026-06-01'));
    const before = await rowOf(database, 'animals', id);

    const result = await useCase.execute(anOperation('registerExit', died(id)), contextOf(member));

    expect(result).toEqual({ status: 'rejected', code: 'ALREADY_RECORDED' });
    expect(await rowOf(database, 'animals', id)).toEqual(before);
  });

  it('refuses an exit before a recorded event', async () => {
    const id = await insertAnimal(database, member);
    await insertInsemination(database, member, id, { occurred_on: '2026-06-02' });

    const result = await useCase.execute(anOperation('registerExit', died(id)), contextOf(member));

    expect(result).toEqual({ status: 'rejected', code: 'DATE_OUT_OF_ORDER' });
    expect(await rowOf(database, 'animals', id)).toMatchObject({ left_on: null });
  });

  it('refuses an exit before the birth', async () => {
    const id = await insertAnimal(database, member, { born_on: '2026-06-02' });

    const result = await useCase.execute(anOperation('registerExit', died(id)), contextOf(member));

    expect(result).toEqual({ status: 'rejected', code: 'DATE_OUT_OF_ORDER' });
  });

  it('ignores an event that was undone', async () => {
    const id = await insertAnimal(database, member);
    await insertCalving(database, member, id, voidedBy(member));

    const result = await useCase.execute(anOperation('registerExit', died(id)), contextOf(member));

    expect(result).toEqual({ status: 'applied', warnings: [] });
  });

  it('does not find an animal that does not exist', async () => {
    const operation = anOperation('registerExit', died(randomUUID()));

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'rejected', code: 'RECORD_NOT_FOUND' });
  });

  it('does not find an animal that was undone', async () => {
    const id = await insertAnimal(database, member, voidedBy(member));

    const result = await useCase.execute(anOperation('registerExit', died(id)), contextOf(member));

    expect(result).toEqual({ status: 'rejected', code: 'RECORD_NOT_FOUND' });
  });

  it('does not find or change an animal of another farm', async () => {
    const id = await insertAnimal(database, neighbor);

    const result = await useCase.execute(anOperation('registerExit', died(id)), contextOf(member));

    expect(result).toEqual({ status: 'rejected', code: 'RECORD_NOT_FOUND' });
    expect(await rowOf(database, 'animals', id)).toMatchObject({ left_on: null });
  });

  it('keeps only one of two exits recorded at once', async () => {
    const id = await insertAnimal(database, member);
    const release = await holdOpen(
      database,
      'SELECT id FROM animals WHERE farm_id = $1 AND id = $2 FOR UPDATE',
      [member.farmId, id],
    );
    const one = anOperation('registerExit', died(id), '2026-12-25T10:00:00.000Z');
    const other = anOperation('registerExit', died(id), '2026-12-25T11:00:00.000Z');

    const first = useCase.execute(one, contextOf(member));
    const second = useCase.execute(other, contextOf(member));
    await waitUntilBlocked(database, 2);
    await release();
    const results = await Promise.all([first, second]);

    expect(results).toContainEqual({ status: 'applied', warnings: [] });
    expect(results).toContainEqual({ status: 'rejected', code: 'ALREADY_RECORDED' });
  });

  it('frees the ear tag', async () => {
    const id = await insertAnimal(database, member, { ear_tag: '42' });
    const operation = anOperation('registerExit', died(id));

    const result = await useCase.execute(operation, contextOf(member));

    const heir = insertAnimal(database, member, { ear_tag: '42' });
    expect(result).toEqual({ status: 'applied', warnings: [] });
    await expect(heir).resolves.toBeTypeOf('string');
  });
});

describe('UndoExit (integration)', () => {
  const useCase = new UndoExit(database);

  it('brings the animal back and clears everything about the exit', async () => {
    const id = await insertAnimal(database, member, { name: 'Mimosa', ear_tag: '42' });
    const before = await rowOf(database, 'animals', id);
    await database.query(
      `UPDATE animals SET left_on = '2026-06-01', exit_reason = 'sold', sale_price = 3500,
         buyer = 'João', exit_registered_by = $2, exit_registered_at = $3 WHERE id = $1`,
      [id, member.userId, REGISTERED_AT],
    );

    const result = await useCase.execute(
      anOperation('undoExit', { animalId: id }),
      contextOf(member),
    );

    expect(result).toEqual({ status: 'applied', warnings: [] });
    expect(await rowOf(database, 'animals', id)).toEqual(before);
  });

  it('brings the animal back without a tag that another one has now', async () => {
    const id = await insertAnimal(database, member, {
      ear_tag: '42',
      ...soldOn(member, '2026-06-01'),
    });
    const heir = await insertAnimal(database, member, { ear_tag: '42' });

    const result = await useCase.execute(
      anOperation('undoExit', { animalId: id }),
      contextOf(member),
    );

    expect(result).toEqual({
      status: 'applied',
      warnings: [{ code: 'EAR_TAG_TAKEN', animalId: id }],
    });
    expect(await rowOf(database, 'animals', id)).toMatchObject({ left_on: null, ear_tag: null });
    expect(await rowOf(database, 'animals', heir)).toMatchObject({ ear_tag: '42' });
  });

  it('undoes the exit it is about', async () => {
    const id = await insertAnimal(database, member, {
      ...soldOn(member, '2026-06-01'),
      exit_registered_at: REGISTERED_AT,
    });
    const operation = anOperation('undoExit', { animalId: id, exitRegisteredAt: REGISTERED_AT });

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'applied', warnings: [] });
    expect(await rowOf(database, 'animals', id)).toMatchObject({ left_on: null });
  });

  it('leaves an exit recorded after the one it is about', async () => {
    const id = await insertAnimal(database, member, soldOn(member, '2026-06-01'));
    const before = await rowOf(database, 'animals', id);
    const operation = anOperation('undoExit', {
      animalId: id,
      exitRegisteredAt: '2026-11-30T10:00:00.000Z',
    });

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'applied', warnings: [] });
    expect(await rowOf(database, 'animals', id)).toEqual(before);
  });

  it('changes nothing for an animal that is on the farm', async () => {
    const id = await insertAnimal(database, member, { ear_tag: '42' });
    const before = await rowOf(database, 'animals', id);

    const result = await useCase.execute(
      anOperation('undoExit', { animalId: id }),
      contextOf(member),
    );

    expect(result).toEqual({ status: 'applied', warnings: [] });
    expect(await rowOf(database, 'animals', id)).toEqual(before);
  });

  it('does not find an animal that was undone', async () => {
    const id = await insertAnimal(database, member, voidedBy(member));

    const result = await useCase.execute(
      anOperation('undoExit', { animalId: id }),
      contextOf(member),
    );

    expect(result).toEqual({ status: 'rejected', code: 'RECORD_NOT_FOUND' });
  });

  it('does not find or change an animal of another farm', async () => {
    const id = await insertAnimal(database, neighbor, soldOn(neighbor, '2026-06-01'));

    const result = await useCase.execute(
      anOperation('undoExit', { animalId: id }),
      contextOf(member),
    );

    expect(result).toEqual({ status: 'rejected', code: 'RECORD_NOT_FOUND' });
    expect(await rowOf(database, 'animals', id)).toMatchObject({ left_on: '2026-06-01' });
  });

  it('waits for the animal to be undone by someone else and does not find it', async () => {
    const id = await insertAnimal(database, member, soldOn(member, '2026-06-01'));
    const release = await holdUndo(database, member, id);
    const operation = anOperation('undoExit', { animalId: id });

    const pending = useCase.execute(operation, contextOf(member));
    await waitUntilBlocked(database, 1);
    await release();
    const result = await pending;

    expect(result).toEqual({ status: 'rejected', code: 'RECORD_NOT_FOUND' });
  });
});
