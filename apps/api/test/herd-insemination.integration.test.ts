import { randomUUID } from 'node:crypto';

import type { SyncOperation } from '@family-herd/contracts/sync';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { CorrectInseminationFather } from '../src/modules/herd/application/use-cases/correct-insemination-father';
import { RegisterInsemination } from '../src/modules/herd/application/use-cases/register-insemination';
import { Database } from '../src/platform/database';
import { truncateAll } from './helpers/db';
import {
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

const database = new Database(process.env.DATABASE_URL ?? '', createMemoryLogger('silent').logger);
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

type NewInsemination = Extract<SyncOperation, { type: 'registerInsemination' }>['data'];

const aNewInsemination = (data: Partial<NewInsemination> = {}): NewInsemination => ({
  inseminationId: randomUUID(),
  cowId: cow,
  fatherName: null,
  occurredOn: '2026-01-10',
  ...data,
});

describe('RegisterInsemination (integration)', () => {
  const useCase = new RegisterInsemination(database);

  it('saves an insemination with its author and time', async () => {
    const data = aNewInsemination({ fatherName: ' Sultão ' });
    const operation = anOperation('registerInsemination', data);

    const result = await useCase.execute(operation, contextOf(member));

    const insemination = await rowOf(database, 'inseminations', data.inseminationId);
    expect(result).toEqual({ status: 'applied', warnings: [] });
    expect(insemination).toMatchObject({
      farm_id: member.farmId,
      animal_id: cow,
      father_name: 'Sultão',
      occurred_on: '2026-01-10',
      registered_by: member.userId,
      voided_at: null,
    });
    expect(new Date(String(insemination.registered_at)).toISOString()).toBe(REGISTERED_AT);
  });

  it('saves an insemination of a pregnant cow, without the name of the father', async () => {
    const earlier = await insertInsemination(database, member, cow);
    await insertPregnancy(database, member, earlier);
    const data = aNewInsemination({ occurredOn: '2026-04-01' });
    const operation = anOperation('registerInsemination', data);

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'applied', warnings: [] });
    expect(await rowOf(database, 'inseminations', data.inseminationId)).toMatchObject({
      father_name: null,
    });
  });

  it('saves an insemination from before the exit that arrives after it', async () => {
    const sold = await insertAnimal(database, member, soldOn(member, '2026-06-01'));
    const data = aNewInsemination({ cowId: sold, occurredOn: '2026-06-01' });
    const operation = anOperation('registerInsemination', data);

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'applied', warnings: [] });
  });

  it('keeps both when two phones record the same insemination with different ids', async () => {
    await insertInsemination(database, member, cow, { occurred_on: '2026-01-10' });
    const data = aNewInsemination({ occurredOn: '2026-01-10' });
    const operation = anOperation('registerInsemination', data);

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'applied', warnings: [] });
    expect(await rowsOf(database, 'inseminations')).toHaveLength(2);
  });

  it.each([
    ['a male', { sex: 'M' }, '2026-01-10', 'NOT_FEMALE'],
    ['a date before her birth', { born_on: '2026-01-11' }, '2026-01-10', 'DATE_OUT_OF_ORDER'],
    ['a date in the future', {}, '2026-12-27', 'DATE_IN_FUTURE'],
  ])('refuses %s and saves nothing', async (_case, row, occurredOn, code) => {
    const animal = await insertAnimal(database, member, row);
    const data = aNewInsemination({ cowId: animal, occurredOn });
    const operation = anOperation('registerInsemination', data);

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'rejected', code });
    expect(await rowsOf(database, 'inseminations')).toEqual([]);
  });

  it('refuses a date after her exit', async () => {
    const sold = await insertAnimal(database, member, soldOn(member, '2026-06-01'));
    const data = aNewInsemination({ cowId: sold, occurredOn: '2026-06-02' });
    const operation = anOperation('registerInsemination', data);

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'rejected', code: 'AFTER_EXIT' });
  });

  it('does not find a cow that does not exist', async () => {
    const data = aNewInsemination({ cowId: randomUUID() });
    const operation = anOperation('registerInsemination', data);

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'rejected', code: 'RECORD_NOT_FOUND' });
  });

  it('does not find a cow that was undone', async () => {
    const undone = await insertAnimal(database, member, voidedBy(member));
    const data = aNewInsemination({ cowId: undone });
    const operation = anOperation('registerInsemination', data);

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'rejected', code: 'RECORD_NOT_FOUND' });
  });

  it('does not find a cow of another farm', async () => {
    const strange = await insertAnimal(database, neighbor);
    const data = aNewInsemination({ cowId: strange });
    const operation = anOperation('registerInsemination', data);

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'rejected', code: 'RECORD_NOT_FOUND' });
    expect(await rowsOf(database, 'inseminations')).toEqual([]);
  });

  it('applies the same insemination again, undone or not, without checking it', async () => {
    const id = await insertInsemination(database, member, cow, voidedBy(member));
    const before = await rowsOf(database, 'inseminations');
    const data = aNewInsemination({ inseminationId: id, cowId: randomUUID() });
    const operation = anOperation('registerInsemination', data);

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'applied', warnings: [] });
    expect(await rowsOf(database, 'inseminations')).toEqual(before);
  });

  it('refuses an id already used on another farm', async () => {
    const strange = await insertAnimal(database, neighbor);
    const id = await insertInsemination(database, neighbor, strange);
    const before = await rowsOf(database, 'inseminations');
    const operation = anOperation('registerInsemination', aNewInsemination({ inseminationId: id }));

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'rejected', code: 'INVALID_OPERATION' });
    expect(await rowsOf(database, 'inseminations')).toEqual(before);
  });

  it('saves one insemination when the same operation arrives twice at once', async () => {
    const operation = anOperation('registerInsemination', aNewInsemination());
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

    expect(results.map(({ status }) => status)).toEqual(['applied', 'applied']);
    expect(await rowsOf(database, 'inseminations')).toHaveLength(1);
  });
});

describe('CorrectInseminationFather (integration)', () => {
  const useCase = new CorrectInseminationFather(database);

  it('changes the father and keeps the author', async () => {
    const id = await insertInsemination(database, member, cow, { father_name: 'Sultão' });
    const before = await rowOf(database, 'inseminations', id);
    const operation = anOperation('correctInseminationFather', {
      inseminationId: id,
      fatherName: ' Trovão ',
    });

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'applied', warnings: [] });
    expect(await rowOf(database, 'inseminations', id)).toEqual({
      ...before,
      father_name: 'Trovão',
    });
  });

  it('clears the father when the name is blank', async () => {
    const id = await insertInsemination(database, member, cow, { father_name: 'Sultão' });
    const operation = anOperation('correctInseminationFather', {
      inseminationId: id,
      fatherName: '  ',
    });

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'applied', warnings: [] });
    expect(await rowOf(database, 'inseminations', id)).toMatchObject({ father_name: null });
  });

  it('does not touch the calves, which show the father of the insemination', async () => {
    const id = await insertInsemination(database, member, cow, { father_name: 'Sultão' });
    const calving = await insertCalving(database, member, cow, { insemination_id: id });
    await insertAnimal(database, member, { mother_id: cow, calving_id: calving });
    const before = await rowsOf(database, 'animals');
    const operation = anOperation('correctInseminationFather', {
      inseminationId: id,
      fatherName: 'Trovão',
    });

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'applied', warnings: [] });
    expect(await rowsOf(database, 'animals')).toEqual(before);
  });

  it('does not find an insemination that does not exist', async () => {
    const operation = anOperation('correctInseminationFather', {
      inseminationId: randomUUID(),
      fatherName: 'Trovão',
    });

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'rejected', code: 'RECORD_NOT_FOUND' });
  });

  it('does not bring back an insemination that was undone', async () => {
    const id = await insertInsemination(database, member, cow, voidedBy(member));
    const before = await rowOf(database, 'inseminations', id);
    const operation = anOperation('correctInseminationFather', {
      inseminationId: id,
      fatherName: 'Trovão',
    });

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'rejected', code: 'RECORD_NOT_FOUND' });
    expect(await rowOf(database, 'inseminations', id)).toEqual(before);
  });

  it('does not find or change an insemination of another farm', async () => {
    const strange = await insertAnimal(database, neighbor);
    const id = await insertInsemination(database, neighbor, strange, { father_name: 'Sultão' });
    const operation = anOperation('correctInseminationFather', {
      inseminationId: id,
      fatherName: 'Trovão',
    });

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'rejected', code: 'RECORD_NOT_FOUND' });
    expect(await rowOf(database, 'inseminations', id)).toMatchObject({ father_name: 'Sultão' });
  });

  it('waits for the insemination to be undone by someone else and does not find it', async () => {
    const id = await insertInsemination(database, member, cow);
    const release = await holdOpen(
      database,
      `WITH locked AS (SELECT id FROM animals WHERE farm_id = $1 AND id = $2 FOR UPDATE)
       UPDATE inseminations SET voided_at = now(), voided_by = $4
       WHERE farm_id = $1 AND id = $3 AND animal_id IN (SELECT id FROM locked)`,
      [member.farmId, cow, id, member.userId],
    );
    const operation = anOperation('correctInseminationFather', {
      inseminationId: id,
      fatherName: 'Trovão',
    });

    const pending = useCase.execute(operation, contextOf(member));
    await waitUntilBlocked(database, 1);
    await release();
    const result = await pending;

    expect(result).toEqual({ status: 'rejected', code: 'RECORD_NOT_FOUND' });
  });
});
