import { randomUUID } from 'node:crypto';
import { inspect } from 'node:util';

import type { SyncOperation } from '@family-herd/contracts/sync';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createMemoryLogger } from '../../../../../test/helpers/memory-logger';
import type { Session } from '../../../../platform/session';
import { aNote, anUndoneExit, APPLIED, FakeHerd } from '../../herd.fake';
import { PushOperations } from './push-operations';

const session: Session = { userId: randomUUID(), farmId: randomUUID() };
const { logger } = createMemoryLogger();

const DAY = '2026-12-01';
const calf = () => ({
  animalId: randomUUID(),
  name: null,
  earTag: null,
  sex: 'F' as const,
  breed: null,
});

/** One valid operation of each type. Typed by it, so a new type has to be added here. */
const data: { [T in SyncOperation['type']]: Extract<SyncOperation, { type: T }>['data'] } = {
  registerAnimal: { ...calf(), bornOn: null, motherId: null, calvingId: null, fatherName: null },
  updateAnimal: { animalId: randomUUID(), changes: { name: 'Mimosa' } },
  registerExit: { animalId: randomUUID(), leftOn: DAY, reason: 'died', deathCause: null },
  undoExit: { animalId: randomUUID() },
  registerInsemination: {
    inseminationId: randomUUID(),
    cowId: randomUUID(),
    fatherName: null,
    occurredOn: DAY,
  },
  registerPregnancy: {
    pregnancyId: randomUUID(),
    cowId: randomUUID(),
    inseminationId: randomUUID(),
    confirmedOn: DAY,
  },
  registerPregnancyLoss: {
    pregnancyLossId: randomUUID(),
    cowId: randomUUID(),
    pregnancyId: randomUUID(),
    occurredOn: DAY,
  },
  registerCalving: {
    calvingId: randomUUID(),
    cowId: randomUUID(),
    inseminationId: null,
    occurredOn: DAY,
    stillbornCount: 0,
    fatherName: null,
    calves: [calf()],
  },
  registerWeaning: { weaningId: randomUUID(), calfId: randomUUID(), occurredOn: DAY },
  correctEventDate: { recordType: 'calving', recordId: randomUUID(), date: DAY },
  correctInseminationFather: { inseminationId: randomUUID(), fatherName: 'Trovão' },
  registerPhoto: { photoId: randomUUID(), animalId: randomUUID(), takenOn: DAY },
  setCoverPhoto: { animalId: randomUUID(), photoId: null },
  registerNote: { noteId: randomUUID(), animalId: randomUUID(), body: 'Vacinada', notedOn: DAY },
  updateNote: { noteId: randomUUID(), body: 'Vacinada', notedOn: DAY },
  voidRecord: { recordType: 'note', recordId: randomUUID() },
  renameFarm: { name: 'Sítio Novo' },
};

const oneOfEachType = Object.entries(data).map(([type, content]) => ({
  id: randomUUID(),
  registeredAt: '2026-12-01T12:00:00.000Z',
  type,
  data: content,
}));

afterEach(() => {
  vi.useRealTimers();
});

describe('PushOperations', () => {
  it('applies the operations one at a time, in order, with one result each', async () => {
    const herd = new FakeHerd();
    const pushOperations = new PushOperations(herd.operations, logger);
    const operations = [aNote(), anUndoneExit(), aNote()];

    const response = await pushOperations.execute(session, operations);

    expect(response).toEqual({
      results: operations.map(({ id }) => ({ operationId: id, status: 'applied', warnings: [] })),
    });
    expect(herd.received.map(({ operation }) => operation)).toEqual(operations);
  });

  it('gives each type of operation to its own use case', async () => {
    const herd = new FakeHerd();
    const pushOperations = new PushOperations(herd.operations, logger);

    await pushOperations.execute(session, oneOfEachType);

    expect(herd.received.map(({ handler }) => handler)).toEqual(
      oneOfEachType.map(({ type }) => type),
    );
    expect(herd.received.map(({ operation }) => operation)).toEqual(oneOfEachType);
  });

  it('uses one UTC date for the whole request, even when midnight passes', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-26T23:59:59.900Z') });
    const herd = new FakeHerd(() => {
      vi.setSystemTime(new Date('2026-12-27T00:00:01.000Z'));
      return APPLIED;
    });
    const pushOperations = new PushOperations(herd.operations, logger);

    await pushOperations.execute(session, [aNote(), aNote()]);

    expect(herd.received.map(({ context }) => context.today)).toEqual(['2026-12-26', '2026-12-26']);
  });

  it('goes on after a refused operation', async () => {
    const herd = new FakeHerd(({ type }) =>
      type === 'undoExit' ? { status: 'rejected', code: 'RECORD_NOT_FOUND' } : APPLIED,
    );
    const pushOperations = new PushOperations(herd.operations, logger);
    const [first, refused, last] = [aNote(), anUndoneExit(), aNote()];

    const response = await pushOperations.execute(session, [first, refused, last]);

    expect(response).toEqual({
      results: [
        { operationId: first.id, status: 'applied', warnings: [] },
        { operationId: refused.id, status: 'rejected', code: 'RECORD_NOT_FOUND' },
        { operationId: last.id, status: 'applied', warnings: [] },
      ],
    });
  });

  it('returns the warnings of an applied operation', async () => {
    const warnings = [{ code: 'EAR_TAG_TAKEN' as const, animalId: randomUUID() }];
    const herd = new FakeHerd(() => ({ status: 'applied', warnings }));
    const pushOperations = new PushOperations(herd.operations, logger);
    const note = aNote();

    const response = await pushOperations.execute(session, [note]);

    expect(response).toEqual({
      results: [{ operationId: note.id, status: 'applied', warnings }],
    });
  });

  it.each([
    ['an unknown type', { ...aNote(), type: 'sellFarm' }],
    ['no type', { id: randomUUID() }],
    ['invalid data', aNote('')],
  ])('refuses alone an operation with %s', async (_case, invalid) => {
    const herd = new FakeHerd();
    const pushOperations = new PushOperations(herd.operations, logger);
    const [first, last] = [aNote(), aNote()];

    const response = await pushOperations.execute(session, [first, invalid, last]);

    expect(response).toEqual({
      results: [
        { operationId: first.id, status: 'applied', warnings: [] },
        { operationId: invalid.id, status: 'rejected', code: 'INVALID_OPERATION' },
        { operationId: last.id, status: 'applied', warnings: [] },
      ],
    });
    expect(herd.received.map(({ operation }) => operation)).toEqual([first, last]);
  });
});

/** What PostgreSQL throws: the message and the detail can quote the record. */
class DatabaseFailure extends Error {
  readonly code = '23514';
  readonly constraint = 'notes_body_check';
  readonly detail: string;

  constructor(values: string) {
    super(`invalid value: "${values}"`);
    this.detail = `Failing row contains (${values}).`;
  }
}

describe('unexpected failure in PushOperations', () => {
  /** The second line looks like a line of the stack. */
  const SECRET_LINES = ['Vendida por 3 mil', '    at the fair (João:1:2)'];
  const SECRET = SECRET_LINES.join('\n');

  const herdFailingOn = (failingId: string) =>
    new FakeHerd(({ id }) => {
      if (id === failingId) throw new DatabaseFailure(SECRET);
      return APPLIED;
    });

  it('fails when the first operation fails, and does not try the later ones', async () => {
    const [failing, last] = [aNote(SECRET), aNote()];
    const herd = herdFailingOn(failing.id);
    const pushOperations = new PushOperations(herd.operations, logger);

    const result = pushOperations.execute(session, [failing, last]);

    await expect(result).rejects.toThrow(`Operation ${failing.id} (registerNote) failed`);
    expect(herd.received).toEqual([]);
  });

  it('returns the results, warnings included, of what came before the failure', async () => {
    const warnings = [{ code: 'EAR_TAG_TAKEN' as const, animalId: randomUUID() }];
    const [warned, refused, failing, last] = [aNote(), aNote(''), aNote(SECRET), aNote()];
    const herd = new FakeHerd(({ id }) => {
      if (id === failing.id) throw new DatabaseFailure(SECRET);
      return { status: 'applied', warnings };
    });
    const pushOperations = new PushOperations(herd.operations, logger);

    const response = await pushOperations.execute(session, [warned, refused, failing, last]);

    expect(response).toEqual({
      results: [
        { operationId: warned.id, status: 'applied', warnings },
        { operationId: refused.id, status: 'rejected', code: 'INVALID_OPERATION' },
      ],
    });
    expect(herd.received.map(({ operation }) => operation)).toEqual([warned]);
  });

  it('logs a failure that the answer does not show', async () => {
    const [first, failing] = [aNote(), aNote(SECRET)];
    const { logger: memoryLogger, lines } = createMemoryLogger();
    const pushOperations = new PushOperations(herdFailingOn(failing.id).operations, memoryLogger);

    await pushOperations.execute(session, [first, failing]);

    expect(lines).toMatchObject([{ msg: 'operation failed', operationId: failing.id }]);
  });

  it('logs the id and the type of the operation, and why it failed', async () => {
    const failing = aNote(SECRET);
    const { logger: memoryLogger, lines } = createMemoryLogger();
    const pushOperations = new PushOperations(herdFailingOn(failing.id).operations, memoryLogger);

    const result = pushOperations.execute(session, [failing]);

    await expect(result).rejects.toThrow();
    expect(lines).toMatchObject([
      {
        msg: 'operation failed',
        operationId: failing.id,
        operationType: 'registerNote',
        err: {
          code: '23514',
          constraint: 'notes_body_check',
          stack: expect.stringContaining('push-operations.test.ts') as unknown,
        },
      },
    ]);
  });

  it('logs the table and the column when PostgreSQL gives no constraint', async () => {
    const schema = { code: '23502', table: 'animals', column: 'sex' };
    const herd = new FakeHerd(() => {
      throw Object.assign(new Error('null value'), schema);
    });
    const { logger: memoryLogger, lines } = createMemoryLogger();
    const pushOperations = new PushOperations(herd.operations, memoryLogger);

    const result = pushOperations.execute(session, [aNote()]);

    await expect(result).rejects.toThrow();
    expect(lines).toMatchObject([{ err: schema }]);
  });

  it('never logs or throws the data of the operation', async () => {
    const failing = aNote(SECRET);
    const { logger: memoryLogger, lines } = createMemoryLogger();
    const pushOperations = new PushOperations(herdFailingOn(failing.id).operations, memoryLogger);

    const error: unknown = await pushOperations
      .execute(session, [failing])
      .catch((e: unknown) => e);

    const seen = `${JSON.stringify(lines)} ${inspect(error)}`;
    expect(seen).toContain('operation failed');
    expect(seen).not.toContain(failing.data.noteId);
    for (const secret of SECRET_LINES) expect(seen).not.toContain(secret);
  });
});
