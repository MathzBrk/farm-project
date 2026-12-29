import { randomUUID } from 'node:crypto';

import { afterAll, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import { applied, processOnce, rejected } from '../src/modules/herd/application/operation';
import { Database } from '../src/platform/database';
import { truncateAll } from './helpers/db';
import { waitUntilBlocked } from './helpers/locks';
import { createMemoryLogger } from './helpers/memory-logger';
import { insertMember, insertRow } from './helpers/records';

const WITH_WARNING = applied([
  { code: 'EAR_TAG_TAKEN', animalId: '0198c5a0-0000-7000-8000-000000000001' },
]);

describe('processOnce (integration)', () => {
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

  const processed = async () => {
    const { rows } = await database.query(
      'SELECT farm_id, id, outcome FROM processed_operations ORDER BY created_at',
    );
    return rows;
  };

  it.each([WITH_WARNING, rejected('DATE_OUT_OF_ORDER')])(
    'answers $status as the first time, without doing the work again',
    async (outcome) => {
      const id = randomUUID();
      await insertRow(database, 'processed_operations', { farm_id: farmId, id, outcome });
      const work = vi.fn(() => Promise.resolve(applied()));

      const result = await database.transaction((tx) => processOnce(tx, farmId, id, work));

      expect(result).toEqual(outcome);
      expect(work).not.toHaveBeenCalled();
    },
  );

  it.each([WITH_WARNING, rejected('DATE_OUT_OF_ORDER')])(
    'does the work the first time and keeps that it was $status',
    async (outcome) => {
      const id = randomUUID();

      const result = await database.transaction((tx) =>
        processOnce(tx, farmId, id, () => Promise.resolve(outcome)),
      );

      expect(result).toEqual(outcome);
      expect(await processed()).toEqual([{ farm_id: farmId, id, outcome }]);
    },
  );

  it('keeps neither the changes nor the outcome when the transaction fails after the work', async () => {
    const id = randomUUID();

    const result = database.transaction(async (tx) => {
      await processOnce(tx, farmId, id, async () => {
        await tx.query('UPDATE farms SET name = $2 WHERE id = $1', [farmId, 'Outra']);
        return applied();
      });
      throw new Error('Connection lost');
    });

    await expect(result).rejects.toThrow('Connection lost');
    expect(await processed()).toEqual([]);
    const { rows } = await database.query('SELECT name FROM farms WHERE id = $1', [farmId]);
    expect(rows).toEqual([{ name: 'Fazenda' }]);
  });

  it('does the work on the next attempt after a failure', async () => {
    const id = randomUUID();
    const failed = database.transaction((tx) =>
      processOnce(tx, farmId, id, () => Promise.reject(new Error('Disk full'))),
    );
    await Promise.allSettled([failed]);

    const result = await database.transaction((tx) =>
      processOnce(tx, farmId, id, () => Promise.resolve(WITH_WARNING)),
    );

    expect(result).toEqual(WITH_WARNING);
    expect(await processed()).toHaveLength(1);
  });

  it('keeps nothing when the work has to start over', async () => {
    const result = await database.transaction((tx) =>
      processOnce(tx, farmId, randomUUID(), () => Promise.resolve(null)),
    );

    expect(result).toBeNull();
    expect(await processed()).toEqual([]);
  });

  it('does not use the outcome of another farm with the same id', async () => {
    const id = randomUUID();
    const other = await insertMember(database);
    await insertRow(database, 'processed_operations', {
      farm_id: other.farmId,
      id,
      outcome: rejected('NOT_FEMALE'),
    });

    const result = await database.transaction((tx) =>
      processOnce(tx, farmId, id, () => Promise.resolve(applied())),
    );

    expect(result).toEqual(applied());
    expect(await processed()).toHaveLength(2);
  });

  describe('while another copy is being processed', () => {
    /** Work that says when it started, and ends only when `finish` is called. */
    function slowWork() {
      const started = Promise.withResolvers<undefined>();
      const finished = Promise.withResolvers<undefined>();
      const finish = () => {
        finished.resolve(undefined);
      };
      // A test that fails halfway must not leave the next ones waiting.
      onTestFinished(finish);
      const work = async () => {
        started.resolve(undefined);
        await finished.promise;
        return WITH_WARNING;
      };
      return { work, started: started.promise, finish };
    }

    it('waits, and answers the same without doing the work', async () => {
      const id = randomUUID();
      const slow = slowWork();
      const first = database.transaction((tx) => processOnce(tx, farmId, id, slow.work));
      await slow.started;
      const work = vi.fn(() => Promise.resolve(applied()));

      const second = database.transaction((tx) => processOnce(tx, farmId, id, work));
      await waitUntilBlocked(database, 1);
      slow.finish();
      await first;
      const result = await second;

      expect(result).toEqual(WITH_WARNING);
      expect(work).not.toHaveBeenCalled();
      expect(await processed()).toHaveLength(1);
    });

    it('does not wait for another farm with the same id', async () => {
      const id = randomUUID();
      const other = await insertMember(database);
      const slow = slowWork();
      const theirs = database.transaction((tx) => processOnce(tx, other.farmId, id, slow.work));
      await slow.started;

      const result = await database.transaction((tx) =>
        processOnce(tx, farmId, id, () => Promise.resolve(applied())),
      );

      expect(result).toEqual(applied());
      expect(await processed()).toMatchObject([{ farm_id: farmId }]);
      slow.finish();
      await theirs;
    });
  });
});
