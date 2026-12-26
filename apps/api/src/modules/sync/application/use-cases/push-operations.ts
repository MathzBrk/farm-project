import {
  operationSchema,
  type PushRequest,
  type PushResponse,
  RejectionCode,
  type SyncOperation,
} from '@family-herd/contracts/sync';

import type { Session } from '../../../../platform/session';
import type { HerdModule, OperationOutcome } from '../../../herd/herd.module';

type Operations = HerdModule['operations'];
type Context = Parameters<Operations['registerAnimal']>[1];

/** Generic, so the compiler knows that the operation belongs to the use case of its type. */
function apply<T extends SyncOperation['type']>(
  operations: Operations,
  operation: Extract<SyncOperation, { type: T }> & { type: T },
  context: Context,
): Promise<OperationOutcome> {
  return operations[operation.type](operation, context);
}

/** Applies what a phone recorded: one operation at a time, in order, with one result each. */
export class PushOperations {
  private readonly operations: Operations;

  constructor(operations: Operations) {
    this.operations = operations;
  }

  async execute(session: Session, received: PushRequest['operations']): Promise<PushResponse> {
    // Once per request, so a batch sent at midnight uses a single date.
    const today = new Date().toISOString().slice(0, 10);
    const context: Context = { ...session, today };
    const results: PushResponse['results'] = [];
    for (const candidate of received) {
      const outcome = await this.applyOne(candidate, context);
      results.push({ operationId: candidate.id, ...outcome });
    }
    return { results };
  }

  private async applyOne(
    candidate: PushRequest['operations'][number],
    context: Context,
  ): Promise<OperationOutcome> {
    const parsed = operationSchema.safeParse(candidate);
    if (!parsed.success) return { status: 'rejected', code: RejectionCode.INVALID_OPERATION };
    return apply(this.operations, parsed.data, context);
  }
}
