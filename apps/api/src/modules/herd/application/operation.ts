import type { RejectionCode, SyncOperation } from '@family-herd/contracts/sync';
import type { Recording } from '@family-herd/domain/herd';

import type { Database } from '../../../platform/database';
import type { OperationContext, OperationOutcome } from '../herd.module';

export type Operation<T extends SyncOperation['type']> = Extract<SyncOperation, { type: T }>;

export type Warnings = Extract<OperationOutcome, { status: 'applied' }>['warnings'];

export const applied = (warnings: Warnings = []): OperationOutcome => ({
  status: 'applied',
  warnings,
});

export const rejected = (code: RejectionCode): OperationOutcome => ({ status: 'rejected', code });

/** The author comes from the session, and the time from the phone's clock. */
export const recordingOf = (
  { registeredAt }: Pick<SyncOperation, 'registeredAt'>,
  { userId, today }: OperationContext,
): Recording => ({ registeredBy: userId, registeredAt, today });

/**
 * Does the work of an operation once. Sent again, the operation gets the first outcome, warnings
 * included, and changes nothing. Null means that the work has to start over: nothing is kept.
 *
 * It comes first in the transaction, before any animal is locked. In this order it cannot cause
 * a deadlock, because whoever holds an animal never waits for an operation.
 */
export async function processOnce<T extends OperationOutcome | null>(
  tx: Pick<Database, 'query'>,
  farmId: string,
  operationId: string,
  work: () => Promise<T>,
): Promise<T | OperationOutcome> {
  // Another copy that arrived at the same time waits here until this one commits.
  await tx.query("SELECT pg_advisory_xact_lock(hashtextextended($1::text || ':' || $2::text, 0))", [
    farmId,
    operationId,
  ]);
  const { rows } = await tx.query<{ outcome: OperationOutcome }>(
    'SELECT outcome FROM processed_operations WHERE farm_id = $1 AND id = $2',
    [farmId, operationId],
  );
  if (rows[0]) return rows[0].outcome;

  const outcome = await work();
  if (outcome) {
    await tx.query('INSERT INTO processed_operations (farm_id, id, outcome) VALUES ($1, $2, $3)', [
      farmId,
      operationId,
      outcome,
    ]);
  }
  return outcome;
}
