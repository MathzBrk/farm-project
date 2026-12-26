import { randomUUID } from 'node:crypto';

import type { SyncOperation } from '@family-herd/contracts/sync';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { RegisterPregnancy } from '../src/modules/herd/application/use-cases/register-pregnancy';
import { RegisterPregnancyLoss } from '../src/modules/herd/application/use-cases/register-pregnancy-loss';
import { Database } from '../src/platform/database';
import { truncateAll } from './helpers/db';
import {
  anOperation,
  contextOf,
  insertCalving,
  insertInsemination,
  insertPregnancy,
  insertPregnancyLoss,
  REGISTERED_AT,
  rowOf,
  rowsOf,
  soldOn,
  voidedBy,
} from './helpers/herd';
import { holdOpen, holdUndo, waitUntilBlocked } from './helpers/locks';
import { createMemoryLogger } from './helpers/memory-logger';
import { insertAnimal, insertMember, type Member } from './helpers/records';

type DataOf<T extends SyncOperation['type']> = Extract<SyncOperation, { type: T }>['data'];

const database = new Database(process.env.DATABASE_URL ?? '', createMemoryLogger('silent').logger);
let member: Member;
let neighbor: Member;
let cow: string;
let insemination: string;

beforeEach(async () => {
  await truncateAll(database);
  member = await insertMember(database);
  neighbor = await insertMember(database);
  cow = await insertAnimal(database, member);
  insemination = await insertInsemination(database, member, cow, { occurred_on: '2026-01-10' });
});
afterAll(() => database.close());

/** A pregnancy recorded on the other farm. */
async function insertNeighborPregnancy(): Promise<string> {
  const strange = await insertAnimal(database, neighbor);
  const strangeInsemination = await insertInsemination(database, neighbor, strange);
  return insertPregnancy(database, neighbor, strangeInsemination);
}

describe('RegisterPregnancy (integration)', () => {
  const useCase = new RegisterPregnancy(database);

  const aNewPregnancy = (
    data: Partial<DataOf<'registerPregnancy'>> = {},
  ): DataOf<'registerPregnancy'> => ({
    pregnancyId: randomUUID(),
    cowId: cow,
    inseminationId: insemination,
    confirmedOn: '2026-03-10',
    ...data,
  });

  it('saves a pregnancy with its author and time', async () => {
    const data = aNewPregnancy();
    const operation = anOperation('registerPregnancy', data);

    const result = await useCase.execute(operation, contextOf(member));

    const pregnancy = await rowOf(database, 'pregnancies', data.pregnancyId);
    expect(result).toEqual({ status: 'applied', warnings: [] });
    expect(pregnancy).toMatchObject({
      farm_id: member.farmId,
      animal_id: cow,
      insemination_id: insemination,
      confirmed_on: '2026-03-10',
      registered_by: member.userId,
    });
    expect(new Date(String(pregnancy.registered_at)).toISOString()).toBe(REGISTERED_AT);
  });

  it('accepts a pregnancy confirmed on the day of the insemination', async () => {
    const operation = anOperation(
      'registerPregnancy',
      aNewPregnancy({ confirmedOn: '2026-01-10' }),
    );

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'applied', warnings: [] });
  });

  it('refuses a pregnancy before the insemination and saves nothing', async () => {
    const operation = anOperation(
      'registerPregnancy',
      aNewPregnancy({ confirmedOn: '2026-01-09' }),
    );

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'rejected', code: 'DATE_OUT_OF_ORDER' });
    expect(await rowsOf(database, 'pregnancies')).toEqual([]);
  });

  it('refuses an insemination of another cow', async () => {
    const other = await insertAnimal(database, member);
    const operation = anOperation('registerPregnancy', aNewPregnancy({ cowId: other }));

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'rejected', code: 'DIFFERENT_COW' });
  });

  it('does not find an insemination that was undone', async () => {
    const undone = await insertInsemination(database, member, cow, voidedBy(member));
    const operation = anOperation('registerPregnancy', aNewPregnancy({ inseminationId: undone }));

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'rejected', code: 'RECORD_NOT_FOUND' });
  });

  it('does not find an insemination of another farm', async () => {
    const strange = await insertInsemination(
      database,
      neighbor,
      await insertAnimal(database, neighbor),
    );
    const operation = anOperation('registerPregnancy', aNewPregnancy({ inseminationId: strange }));

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'rejected', code: 'RECORD_NOT_FOUND' });
  });

  it('does not find a cow of another farm', async () => {
    const strange = await insertAnimal(database, neighbor);
    const operation = anOperation('registerPregnancy', aNewPregnancy({ cowId: strange }));

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'rejected', code: 'RECORD_NOT_FOUND' });
    expect(await rowsOf(database, 'pregnancies')).toEqual([]);
  });

  it('applies the same pregnancy again, undone or not, without checking it', async () => {
    const id = await insertPregnancy(database, member, insemination, voidedBy(member));
    const before = await rowsOf(database, 'pregnancies');
    const data = aNewPregnancy({ pregnancyId: id, confirmedOn: '2026-01-09' });
    const operation = anOperation('registerPregnancy', data);

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'applied', warnings: [] });
    expect(await rowsOf(database, 'pregnancies')).toEqual(before);
  });

  it('refuses an id already used on another farm', async () => {
    const id = await insertNeighborPregnancy();
    const before = await rowsOf(database, 'pregnancies');
    const operation = anOperation('registerPregnancy', aNewPregnancy({ pregnancyId: id }));

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'rejected', code: 'INVALID_OPERATION' });
    expect(await rowsOf(database, 'pregnancies')).toEqual(before);
  });

  it('waits for the cow to be undone by someone else and does not find it', async () => {
    const release = await holdUndo(database, member, cow);
    const operation = anOperation('registerPregnancy', aNewPregnancy());

    const pending = useCase.execute(operation, contextOf(member));
    await waitUntilBlocked(database, 1);
    await release();
    const result = await pending;

    expect(result).toEqual({ status: 'rejected', code: 'RECORD_NOT_FOUND' });
  });

  it('does not find a cow that was undone', async () => {
    const undone = await insertAnimal(database, member, voidedBy(member));
    const operation = anOperation('registerPregnancy', aNewPregnancy({ cowId: undone }));

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'rejected', code: 'RECORD_NOT_FOUND' });
  });
});

describe('RegisterPregnancyLoss (integration)', () => {
  const useCase = new RegisterPregnancyLoss(database);
  let pregnancy: string;

  beforeEach(async () => {
    pregnancy = await insertPregnancy(database, member, insemination);
  });

  const aNewLoss = (
    data: Partial<DataOf<'registerPregnancyLoss'>> = {},
  ): DataOf<'registerPregnancyLoss'> => ({
    pregnancyLossId: randomUUID(),
    cowId: cow,
    pregnancyId: pregnancy,
    occurredOn: '2026-05-10',
    ...data,
  });

  it('saves a loss with its author and time', async () => {
    const data = aNewLoss();
    const operation = anOperation('registerPregnancyLoss', data);

    const result = await useCase.execute(operation, contextOf(member));

    const loss = await rowOf(database, 'pregnancy_losses', data.pregnancyLossId);
    expect(result).toEqual({ status: 'applied', warnings: [] });
    expect(loss).toMatchObject({
      farm_id: member.farmId,
      animal_id: cow,
      pregnancy_id: pregnancy,
      occurred_on: '2026-05-10',
      registered_by: member.userId,
    });
    expect(new Date(String(loss.registered_at)).toISOString()).toBe(REGISTERED_AT);
  });

  it('refuses a second loss of the same pregnancy', async () => {
    await insertPregnancyLoss(database, member, pregnancy);
    const operation = anOperation('registerPregnancyLoss', aNewLoss());

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'rejected', code: 'ALREADY_RECORDED' });
    expect(await rowsOf(database, 'pregnancy_losses')).toHaveLength(1);
  });

  it('accepts a new loss after the first one was undone', async () => {
    await insertPregnancyLoss(database, member, pregnancy, voidedBy(member));
    const operation = anOperation('registerPregnancyLoss', aNewLoss());

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'applied', warnings: [] });
  });

  it('refuses a loss after the calving of the same insemination', async () => {
    await insertCalving(database, member, cow, { insemination_id: insemination });
    const operation = anOperation('registerPregnancyLoss', aNewLoss({ occurredOn: '2026-12-01' }));

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'rejected', code: 'ALREADY_RECORDED' });
    expect(await rowsOf(database, 'pregnancy_losses')).toEqual([]);
  });

  it('accepts a loss after that calving was undone', async () => {
    const calving = { insemination_id: insemination, ...voidedBy(member) };
    await insertCalving(database, member, cow, calving);
    const operation = anOperation('registerPregnancyLoss', aNewLoss({ occurredOn: '2026-12-01' }));

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'applied', warnings: [] });
  });

  it('applies a saved loss again when the calving came after it', async () => {
    const id = await insertPregnancyLoss(database, member, pregnancy);
    await insertCalving(database, member, cow, { insemination_id: insemination });
    const operation = anOperation('registerPregnancyLoss', aNewLoss({ pregnancyLossId: id }));

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'applied', warnings: [] });
    expect(await rowsOf(database, 'pregnancy_losses')).toHaveLength(1);
  });

  it('keeps one of two losses of the same pregnancy recorded at once', async () => {
    const release = await holdOpen(
      database,
      'SELECT id FROM animals WHERE farm_id = $1 AND id = $2 FOR UPDATE',
      [member.farmId, cow],
    );
    const one = anOperation('registerPregnancyLoss', aNewLoss());
    const other = anOperation('registerPregnancyLoss', aNewLoss());

    const first = useCase.execute(one, contextOf(member));
    const second = useCase.execute(other, contextOf(member));
    await waitUntilBlocked(database, 2);
    await release();
    const results = await Promise.all([first, second]);

    expect(results).toContainEqual({ status: 'applied', warnings: [] });
    expect(results).toContainEqual({ status: 'rejected', code: 'ALREADY_RECORDED' });
    expect(await rowsOf(database, 'pregnancy_losses')).toHaveLength(1);
  });

  it('refuses a loss before the pregnancy was confirmed', async () => {
    const operation = anOperation('registerPregnancyLoss', aNewLoss({ occurredOn: '2026-03-09' }));

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'rejected', code: 'DATE_OUT_OF_ORDER' });
  });

  it('refuses a loss after her exit', async () => {
    const sold = await insertAnimal(database, member, soldOn(member, '2026-05-09'));
    const herInsemination = await insertInsemination(database, member, sold);
    const herPregnancy = await insertPregnancy(database, member, herInsemination);
    const data = aNewLoss({ cowId: sold, pregnancyId: herPregnancy });
    const operation = anOperation('registerPregnancyLoss', data);

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'rejected', code: 'AFTER_EXIT' });
  });

  it('refuses a pregnancy of another cow', async () => {
    const other = await insertAnimal(database, member);
    const operation = anOperation('registerPregnancyLoss', aNewLoss({ cowId: other }));

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'rejected', code: 'DIFFERENT_COW' });
  });

  it('does not find a pregnancy that was undone', async () => {
    const undone = await insertPregnancy(database, member, insemination, voidedBy(member));
    const operation = anOperation('registerPregnancyLoss', aNewLoss({ pregnancyId: undone }));

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'rejected', code: 'RECORD_NOT_FOUND' });
  });

  it('does not find a pregnancy of another farm', async () => {
    const strange = await insertNeighborPregnancy();
    const operation = anOperation('registerPregnancyLoss', aNewLoss({ pregnancyId: strange }));

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'rejected', code: 'RECORD_NOT_FOUND' });
    expect(await rowsOf(database, 'pregnancy_losses')).toEqual([]);
  });

  it('applies the same loss again, undone or not, without checking it', async () => {
    const id = await insertPregnancyLoss(database, member, pregnancy, voidedBy(member));
    const before = await rowsOf(database, 'pregnancy_losses');
    const data = aNewLoss({ pregnancyLossId: id, occurredOn: '2026-03-09' });
    const operation = anOperation('registerPregnancyLoss', data);

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'applied', warnings: [] });
    expect(await rowsOf(database, 'pregnancy_losses')).toEqual(before);
  });

  it('refuses an id already used on another farm', async () => {
    const strangePregnancy = await insertNeighborPregnancy();
    const id = await insertPregnancyLoss(database, neighbor, strangePregnancy);
    const before = await rowsOf(database, 'pregnancy_losses');
    const operation = anOperation('registerPregnancyLoss', aNewLoss({ pregnancyLossId: id }));

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'rejected', code: 'INVALID_OPERATION' });
    expect(await rowsOf(database, 'pregnancy_losses')).toEqual(before);
  });

  it('does not find a cow that was undone', async () => {
    const undone = await insertAnimal(database, member, voidedBy(member));
    const operation = anOperation('registerPregnancyLoss', aNewLoss({ cowId: undone }));

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'rejected', code: 'RECORD_NOT_FOUND' });
  });

  it('does not find a cow of another farm', async () => {
    const strange = await insertAnimal(database, neighbor);
    const operation = anOperation('registerPregnancyLoss', aNewLoss({ cowId: strange }));

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'rejected', code: 'RECORD_NOT_FOUND' });
  });
});
