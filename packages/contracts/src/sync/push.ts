import { z } from 'zod';

import { id } from './fields';

/** Why the server refused an operation. The app explains each one in plain pt-BR. */
export const RejectionCode = {
  INVALID_OPERATION: 'INVALID_OPERATION',
  RECORD_NOT_FOUND: 'RECORD_NOT_FOUND',
  NOT_FEMALE: 'NOT_FEMALE',
  DIFFERENT_COW: 'DIFFERENT_COW',
  OWN_MOTHER: 'OWN_MOTHER',
  DATE_IN_FUTURE: 'DATE_IN_FUTURE',
  DATE_OUT_OF_ORDER: 'DATE_OUT_OF_ORDER',
  AFTER_EXIT: 'AFTER_EXIT',
  ALREADY_RECORDED: 'ALREADY_RECORDED',
  HAS_LINKED_RECORDS: 'HAS_LINKED_RECORDS',
  BIRTH_FROM_CALVING: 'BIRTH_FROM_CALVING',
} as const;

export type RejectionCode = (typeof RejectionCode)[keyof typeof RejectionCode];

/** What the family still has to fix in an operation that was recorded. */
export const WarningCode = { EAR_TAG_TAKEN: 'EAR_TAG_TAKEN' } as const;

export type WarningCode = (typeof WarningCode)[keyof typeof WarningCode];

/**
 * `POST /api/sync/push`. Only the ids are checked here: each operation then goes through
 * `operationSchema` on its own, so a bad one is rejected without holding back the others.
 */
export const pushRequestSchema = z.object({
  operations: z.array(z.looseObject({ id })).min(1).max(50),
});

export type PushRequest = z.infer<typeof pushRequestSchema>;

const warning = z.object({ code: z.enum(WarningCode), animalId: id });

const operationResult = z.discriminatedUnion('status', [
  z.object({
    operationId: id,
    status: z.literal('applied'),
    /** A phone with an older app may not know a newer warning: it skips only that one. */
    warnings: z
      .array(warning.nullable().catch(null))
      .transform((warnings) => warnings.filter((known) => known !== null)),
  }),
  z.object({
    operationId: id,
    status: z.literal('rejected'),
    /** Same for a newer code: without this, an old app could not read the answer at all. */
    code: z.enum(RejectionCode).catch(RejectionCode.INVALID_OPERATION),
  }),
]);

/**
 * One result per operation, in the order of the request. There may be fewer results than
 * operations: when something unexpected fails, the server stops there and answers for the ones
 * before it. The phone keeps the operations without a result and sends them again. When the first
 * one fails there is nothing to answer, and the request is a 500.
 */
export const pushResponseSchema = z.object({ results: z.array(operationResult) });

export type PushResponse = z.infer<typeof pushResponseSchema>;
