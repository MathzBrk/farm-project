import {
  operationSchema,
  type PushRequest,
  type PushResponse,
  RejectionCode,
  type SyncOperation,
} from '@family-herd/contracts/sync';

import type { Logger } from '../../../../platform/logger';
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

/**
 * The same failure, safe to log. The message of an unexpected error and PostgreSQL's `detail` can
 * quote the values of the record, so only where and why it failed is kept.
 */
function withoutData(error: unknown, { id, type }: SyncOperation): Error {
  const safe = new Error(`Operation ${id} (${type}) failed`);
  if (!(error instanceof Error)) return safe;
  // The stack starts with the message, which can have lines that look like frames.
  const stack = error.stack?.replace(error.message, '') ?? '';
  const frames = stack.split('\n').filter((line) => /^ +at /.test(line));
  safe.stack = [`${error.name}: ${safe.message}`, ...frames].join('\n');
  return Object.assign(safe, {
    code: 'code' in error ? error.code : undefined,
    table: 'table' in error ? error.table : undefined,
    column: 'column' in error ? error.column : undefined,
    constraint: 'constraint' in error ? error.constraint : undefined,
  });
}

/**
 * Applies what a phone recorded: one operation at a time, in order, with one result each. It stops
 * at an unexpected failure, and returns the results of what came before it.
 */
export class PushOperations {
  private readonly operations: Operations;
  private readonly logger: Logger;

  constructor(operations: Operations, logger: Logger) {
    this.operations = operations;
    this.logger = logger;
  }

  async execute(session: Session, received: PushRequest['operations']): Promise<PushResponse> {
    // Once per request, so a batch sent at midnight uses a single date.
    const today = new Date().toISOString().slice(0, 10);
    const context: Context = { ...session, today };
    const results: PushResponse['results'] = [];
    for (const candidate of received) {
      try {
        const outcome = await this.applyOne(candidate, context);
        results.push({ operationId: candidate.id, ...outcome });
      } catch (error) {
        // An error now would lose the results so far. Their warnings would never come back: sent
        // again, an operation already saved is applied without being validated.
        if (results.length === 0) throw error;
        break;
      }
    }
    return { results };
  }

  private async applyOne(
    candidate: PushRequest['operations'][number],
    context: Context,
  ): Promise<OperationOutcome> {
    const parsed = operationSchema.safeParse(candidate);
    if (!parsed.success) return { status: 'rejected', code: RejectionCode.INVALID_OPERATION };
    try {
      return await apply(this.operations, parsed.data, context);
    } catch (error) {
      const { id, type } = parsed.data;
      const failure = withoutData(error, parsed.data);
      this.logger.error({ operationId: id, operationType: type, err: failure }, 'operation failed');
      // Not the original: the error handler logs whatever reaches it.
      throw failure;
    }
  }
}
