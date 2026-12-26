import type { RejectionCode, SyncOperation } from '@family-herd/contracts/sync';
import type { Recording } from '@family-herd/domain/herd';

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
