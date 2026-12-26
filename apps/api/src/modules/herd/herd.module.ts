import type {
  PullResponse,
  RejectionCode,
  SyncOperation,
  WarningCode,
} from '@family-herd/contracts/sync';
import type { LocalDate } from '@family-herd/domain/herd';
import type { Router } from 'express';

import type { Session } from '../../platform/session';

/** The author and the farm come from the session; `today` is the UTC date. */
export type OperationContext = Session & { today: LocalDate };

export type OperationOutcome =
  | { status: 'applied'; warnings: { code: WarningCode; animalId: string }[] }
  | { status: 'rejected'; code: RejectionCode };

/** One use case per operation. A missing one does not compile. */
type OperationHandlers = {
  readonly [T in SyncOperation['type']]: (
    operation: Extract<SyncOperation, { type: T }>,
    context: OperationContext,
  ) => Promise<OperationOutcome>;
};

/** What the herd module offers to `routes.ts` and to the sync. */
export type HerdModule = {
  /** Photo files and the diary search: what cannot wait in the phone's queue. */
  router: Router;
  operations: OperationHandlers;
  /** Every record of the farm that was not undone. */
  readHerd: (farmId: string) => Promise<Omit<PullResponse, 'farm' | 'members'>>;
};
