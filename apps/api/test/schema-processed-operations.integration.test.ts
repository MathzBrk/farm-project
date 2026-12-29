import { randomUUID } from 'node:crypto';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { Database } from '../src/platform/database';
import { truncateAll } from './helpers/db';
import { createMemoryLogger } from './helpers/memory-logger';
import { insertMember, insertRow } from './helpers/records';

const APPLIED = { status: 'applied', warnings: [] };

describe('schema: processed operations (integration)', () => {
  const database = new Database(
    process.env.DATABASE_URL ?? '',
    createMemoryLogger('silent').logger,
  );
  let farmId: string;

  beforeEach(async () => {
    await truncateAll(database);
    ({ farmId } = await insertMember(database));
  });
  afterAll(() => database.close());

  it.each([
    { status: 'applied', warnings: [{ code: 'EAR_TAG_TAKEN', animalId: randomUUID() }] },
    { status: 'rejected', code: 'DATE_OUT_OF_ORDER' },
  ])('keeps the outcome $status as it was', async (outcome) => {
    const id = randomUUID();

    await insertRow(database, 'processed_operations', { farm_id: farmId, id, outcome });

    const { rows } = await database.query(
      'SELECT outcome FROM processed_operations WHERE farm_id = $1 AND id = $2',
      [farmId, id],
    );
    expect(rows).toEqual([{ outcome }]);
  });

  it('refuses the same operation twice on a farm', async () => {
    const operation = { farm_id: farmId, id: randomUUID(), outcome: APPLIED };
    await insertRow(database, 'processed_operations', operation);

    const result = insertRow(database, 'processed_operations', operation);

    await expect(result).rejects.toMatchObject({ constraint: 'processed_operations_pkey' });
  });

  it('accepts the same operation id on another farm', async () => {
    const id = randomUUID();
    const other = await insertMember(database);
    await insertRow(database, 'processed_operations', { farm_id: farmId, id, outcome: APPLIED });

    await insertRow(database, 'processed_operations', {
      farm_id: other.farmId,
      id,
      outcome: APPLIED,
    });

    const { rows } = await database.query('SELECT farm_id FROM processed_operations');
    expect(rows).toHaveLength(2);
  });

  it.each([
    ['without a status', { warnings: [] }],
    ['with an unknown status', { status: 'waiting' }],
    ['with a null status', { status: null }],
    ['that is not an object', '"applied"'],
  ])('refuses an outcome %s', async (_, outcome) => {
    const operation = { farm_id: farmId, id: randomUUID(), outcome };

    const result = insertRow(database, 'processed_operations', operation);

    await expect(result).rejects.toMatchObject({
      constraint: 'processed_operations_outcome_check',
    });
  });
});
