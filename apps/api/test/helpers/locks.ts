import { onTestFinished, vi } from 'vitest';

import type { Database } from '../../src/platform/database';
import type { Member } from './records';

/**
 * Runs a statement in a transaction that stays open, so whatever needs the same rows waits.
 * Returns the function that commits it.
 */
export async function holdOpen(
  database: Database,
  statement: string,
  params?: unknown[],
): Promise<() => Promise<void>> {
  const executed = Promise.withResolvers<undefined>();
  const released = Promise.withResolvers<undefined>();
  const finished = database.transaction(async (tx) => {
    await tx.query(statement, params);
    executed.resolve(undefined);
    await released.promise;
  });
  await Promise.race([executed.promise, finished]);
  const release = () => {
    released.resolve(undefined);
    return finished;
  };
  // A test that fails halfway must not leave the next ones waiting.
  onTestFinished(release);
  return release;
}

/** Undoes an animal in a transaction that stays open; returns the function that commits it. */
export const holdUndo = (database: Database, member: Member, animalId: string) =>
  holdOpen(
    database,
    'UPDATE animals SET voided_at = now(), voided_by = $3 WHERE farm_id = $1 AND id = $2',
    [member.farmId, animalId, member.userId],
  );

/** Waits until that many connections are stopped by a lock, so they really run at once. */
export async function waitUntilBlocked(database: Database, connections: number): Promise<void> {
  await vi.waitFor(
    async () => {
      const { rows } = await database.query<{ blocked: number }>(
        `SELECT count(*)::int AS blocked FROM pg_stat_activity
         WHERE datname = current_database() AND wait_event_type = 'Lock'`,
      );
      if (rows[0]?.blocked !== connections) {
        throw new Error(`${String(rows[0]?.blocked)} of ${String(connections)} blocked`);
      }
    },
    { timeout: 4_000, interval: 20 },
  );
}
