import { randomUUID } from 'node:crypto';

import type { SyncOperation } from '@family-herd/contracts/sync';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { RegisterWeaning } from '../src/modules/herd/application/use-cases/register-weaning';
import { Database } from '../src/platform/database';
import { truncateAll } from './helpers/db';
import {
  anOperation,
  contextOf,
  insertWeaning,
  REGISTERED_AT,
  rowOf,
  rowsOf,
  soldOn,
  voidedBy,
} from './helpers/herd';
import { holdOpen, waitUntilBlocked } from './helpers/locks';
import { createMemoryLogger } from './helpers/memory-logger';
import { insertAnimal, insertMember, type Member } from './helpers/records';

type NewWeaning = Extract<SyncOperation, { type: 'registerWeaning' }>['data'];

describe('RegisterWeaning (integration)', () => {
  const database = new Database(
    process.env.DATABASE_URL ?? '',
    createMemoryLogger('silent').logger,
  );
  const useCase = new RegisterWeaning(database);
  let member: Member;
  let neighbor: Member;
  let calf: string;

  beforeEach(async () => {
    await truncateAll(database);
    member = await insertMember(database);
    neighbor = await insertMember(database);
    calf = await insertAnimal(database, member, { born_on: '2025-01-10' });
  });
  afterAll(() => database.close());

  const aNewWeaning = (data: Partial<NewWeaning> = {}): NewWeaning => ({
    weaningId: randomUUID(),
    calfId: calf,
    occurredOn: '2025-08-10',
    ...data,
  });

  it('saves a weaning with its author and time', async () => {
    const data = aNewWeaning();
    const operation = anOperation('registerWeaning', data);

    const result = await useCase.execute(operation, contextOf(member));

    const weaning = await rowOf(database, 'weanings', data.weaningId);
    expect(result).toEqual({ status: 'applied', warnings: [] });
    expect(weaning).toMatchObject({
      farm_id: member.farmId,
      calf_id: calf,
      occurred_on: '2025-08-10',
      registered_by: member.userId,
    });
    expect(new Date(String(weaning.registered_at)).toISOString()).toBe(REGISTERED_AT);
  });

  it('saves a weaning more than 365 days after the birth', async () => {
    const operation = anOperation('registerWeaning', aNewWeaning({ occurredOn: '2026-02-01' }));

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'applied', warnings: [] });
  });

  it('refuses a second weaning', async () => {
    await insertWeaning(database, member, calf);
    const operation = anOperation('registerWeaning', aNewWeaning());

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'rejected', code: 'ALREADY_RECORDED' });
    expect(await rowsOf(database, 'weanings')).toHaveLength(1);
  });

  it('accepts a new weaning after the first one was undone', async () => {
    await insertWeaning(database, member, calf, voidedBy(member));
    const operation = anOperation('registerWeaning', aNewWeaning());

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'applied', warnings: [] });
  });

  it('keeps one of two weanings of the same calf recorded at once', async () => {
    const release = await holdOpen(
      database,
      'SELECT id FROM animals WHERE farm_id = $1 AND id = $2 FOR UPDATE',
      [member.farmId, calf],
    );
    const one = anOperation('registerWeaning', aNewWeaning());
    const other = anOperation('registerWeaning', aNewWeaning());

    const first = useCase.execute(one, contextOf(member));
    const second = useCase.execute(other, contextOf(member));
    await waitUntilBlocked(database, 2);
    await release();
    const results = await Promise.all([first, second]);

    expect(results).toContainEqual({ status: 'applied', warnings: [] });
    expect(results).toContainEqual({ status: 'rejected', code: 'ALREADY_RECORDED' });
    expect(await rowsOf(database, 'weanings')).toHaveLength(1);
  });

  it('refuses a weaning before the birth and saves nothing', async () => {
    const operation = anOperation('registerWeaning', aNewWeaning({ occurredOn: '2025-01-09' }));

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'rejected', code: 'DATE_OUT_OF_ORDER' });
    expect(await rowsOf(database, 'weanings')).toEqual([]);
  });

  it('refuses a weaning after the calf left the farm', async () => {
    const sold = await insertAnimal(database, member, soldOn(member, '2025-08-09'));
    const operation = anOperation('registerWeaning', aNewWeaning({ calfId: sold }));

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'rejected', code: 'AFTER_EXIT' });
  });

  it('does not find a calf that was undone', async () => {
    const undone = await insertAnimal(database, member, voidedBy(member));
    const operation = anOperation('registerWeaning', aNewWeaning({ calfId: undone }));

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'rejected', code: 'RECORD_NOT_FOUND' });
  });

  it('does not find a calf of another farm', async () => {
    const strange = await insertAnimal(database, neighbor);
    const operation = anOperation('registerWeaning', aNewWeaning({ calfId: strange }));

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'rejected', code: 'RECORD_NOT_FOUND' });
    expect(await rowsOf(database, 'weanings')).toEqual([]);
  });

  it('applies the same weaning again, undone or not, without checking it', async () => {
    const id = await insertWeaning(database, member, calf, voidedBy(member));
    const before = await rowsOf(database, 'weanings');
    const data = aNewWeaning({ weaningId: id, occurredOn: '2025-01-09' });
    const operation = anOperation('registerWeaning', data);

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'applied', warnings: [] });
    expect(await rowsOf(database, 'weanings')).toEqual(before);
  });

  it('refuses an id already used on another farm', async () => {
    const strange = await insertAnimal(database, neighbor);
    const id = await insertWeaning(database, neighbor, strange);
    const before = await rowsOf(database, 'weanings');
    const operation = anOperation('registerWeaning', aNewWeaning({ weaningId: id }));

    const result = await useCase.execute(operation, contextOf(member));

    expect(result).toEqual({ status: 'rejected', code: 'INVALID_OPERATION' });
    expect(await rowsOf(database, 'weanings')).toEqual(before);
  });
});
