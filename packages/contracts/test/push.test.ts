import { describe, expect, it } from 'vitest';

import {
  operationSchema,
  pushRequestSchema,
  pushResponseSchema,
  RejectionCode,
  WarningCode,
} from '../src/sync/index';
import { uuid } from './farm.fixture';

const undoExit = (n: number) => ({
  id: uuid(n),
  type: 'undoExit',
  registeredAt: '2026-12-20T10:00:00.000Z',
  data: { animalId: uuid(10) },
});

const batchOf = (length: number) => ({
  operations: Array.from({ length }, (_, index) => undoExit(index)),
});

describe('pushRequestSchema', () => {
  it.each([
    [0, false],
    [1, true],
    [50, true],
    [51, false],
  ])('a batch of %i operations: %s', (length, accepted) => {
    expect(pushRequestSchema.safeParse(batchOf(length)).success).toBe(accepted);
  });

  it('lets a bad operation through, to be rejected alone', () => {
    const bad = { id: uuid(2), type: 'sellFarm' };
    const { operations } = pushRequestSchema.parse({ operations: [undoExit(1), bad, undoExit(3)] });

    expect(operations.map((item) => operationSchema.safeParse(item).success)).toEqual([
      true,
      false,
      true,
    ]);
  });

  it('refuses an operation without an id, which could not be answered', () => {
    expect(pushRequestSchema.safeParse({ operations: [{ type: 'undoExit' }] }).success).toBe(false);
  });
});

describe('pushResponseSchema', () => {
  it('reads applied, warned and rejected operations in order', () => {
    const response = {
      results: [
        { operationId: uuid(1), status: 'applied', warnings: [] },
        {
          operationId: uuid(2),
          status: 'applied',
          warnings: [{ code: WarningCode.EAR_TAG_TAKEN, animalId: uuid(10) }],
        },
        { operationId: uuid(3), status: 'rejected', code: RejectionCode.NOT_FEMALE },
      ],
    };

    expect(pushResponseSchema.parse(response)).toEqual(response);
  });

  it('still reads the answer of a newer server', () => {
    const known = { code: WarningCode.EAR_TAG_TAKEN, animalId: uuid(10) };
    const response = {
      results: [
        { operationId: uuid(1), status: 'applied', warnings: [known, { code: 'NEW_WARNING' }] },
        { operationId: uuid(2), status: 'rejected', code: 'NEW_CODE' },
      ],
    };

    expect(pushResponseSchema.parse(response).results).toEqual([
      { operationId: uuid(1), status: 'applied', warnings: [known] },
      { operationId: uuid(2), status: 'rejected', code: RejectionCode.INVALID_OPERATION },
    ]);
  });
});
