import { randomUUID } from 'node:crypto';

import { pushResponseSchema, type SyncOperation } from '@family-herd/contracts/sync';
import express, { json } from 'express';
import { pinoHttp } from 'pino-http';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import type { HerdModule, OperationOutcome } from '../src/modules/herd/herd.module';
import { createSyncModule } from '../src/modules/sync/sync.module';
import { createErrorHandler } from '../src/platform/errors';
import { type Session, setSession } from '../src/platform/session';
import { createMemoryLogger } from './helpers/memory-logger';
import { createTestServer } from './helpers/test-server';

type Operations = HerdModule['operations'];
type Context = Parameters<Operations['registerAnimal']>[1];
interface Received {
  handler: SyncOperation['type'];
  operation: SyncOperation;
  context: Context;
}

const APPLIED: OperationOutcome = { status: 'applied', warnings: [] };

/** Stands in for the herd module: remembers what it received and answers `answer`. */
class FakeHerd {
  readonly received: Received[] = [];
  readonly operations: Operations;
  private readonly answer: (operation: SyncOperation) => OperationOutcome;

  constructor(answer: (operation: SyncOperation) => OperationOutcome = () => APPLIED) {
    this.answer = answer;
    this.operations = {
      registerAnimal: this.handlerOf('registerAnimal'),
      updateAnimal: this.handlerOf('updateAnimal'),
      registerExit: this.handlerOf('registerExit'),
      undoExit: this.handlerOf('undoExit'),
      registerInsemination: this.handlerOf('registerInsemination'),
      registerPregnancy: this.handlerOf('registerPregnancy'),
      registerPregnancyLoss: this.handlerOf('registerPregnancyLoss'),
      registerCalving: this.handlerOf('registerCalving'),
      registerWeaning: this.handlerOf('registerWeaning'),
      correctEventDate: this.handlerOf('correctEventDate'),
      correctInseminationFather: this.handlerOf('correctInseminationFather'),
      registerPhoto: this.handlerOf('registerPhoto'),
      setCoverPhoto: this.handlerOf('setCoverPhoto'),
      registerNote: this.handlerOf('registerNote'),
      updateNote: this.handlerOf('updateNote'),
      voidRecord: this.handlerOf('voidRecord'),
    };
  }

  private handlerOf(handler: SyncOperation['type']) {
    return async (operation: SyncOperation, context: Context): Promise<OperationOutcome> => {
      // Let another operation overtake this one if the push did not wait for it.
      await new Promise((resolve) => setImmediate(resolve));
      const outcome = this.answer(operation);
      this.received.push({ handler, operation, context });
      return outcome;
    };
  }
}

const session: Session = { userId: randomUUID(), farmId: randomUUID() };

/** The router as `routes.ts` mounts it, for someone who is already signed in. */
function appWith(herd: FakeHerd, signedIn: Session = session) {
  const { logger, lines } = createMemoryLogger();
  const app = express();
  app.use(pinoHttp({ logger }), json({ limit: '2mb' }), (_req, res, next) => {
    setSession(res, signedIn);
    next();
  });
  app.use('/api', createSyncModule({ operations: herd.operations, logger }).router);
  app.use(createErrorHandler({ exposeDetails: true }));
  return { app, lines };
}

const registration = () => ({ id: randomUUID(), registeredAt: '2026-12-01T12:00:00.000Z' });

const aNote = (body = 'Vacinada') => ({
  ...registration(),
  type: 'registerNote' as const,
  data: { noteId: randomUUID(), animalId: randomUUID(), body, notedOn: '2026-12-01' },
});

const anUndoneExit = () => ({
  ...registration(),
  type: 'undoExit' as const,
  data: { animalId: randomUUID() },
});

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
};

const oneOfEachType = Object.entries(data).map(([type, content]) => ({
  ...registration(),
  type,
  data: content,
}));

afterEach(() => {
  vi.useRealTimers();
});

describe('POST /api/sync/push (integration)', () => {
  it('applies the operations one at a time, in order, with one result each', async () => {
    const herd = new FakeHerd();
    const { app } = appWith(herd);
    const operations = [aNote(), anUndoneExit(), aNote()];

    const response = await request(app).post('/api/sync/push').send({ operations });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      results: operations.map(({ id }) => ({ operationId: id, status: 'applied', warnings: [] })),
    });
    expect(herd.received.map(({ operation }) => operation)).toEqual(operations);
  });

  it('gives each type of operation to its own use case', async () => {
    const herd = new FakeHerd();
    const { app } = appWith(herd);

    const response = await request(app).post('/api/sync/push').send({ operations: oneOfEachType });

    expect(response.status).toBe(200);
    expect(herd.received.map(({ handler }) => handler)).toEqual(
      oneOfEachType.map(({ type }) => type),
    );
    expect(herd.received.map(({ operation }) => operation)).toEqual(oneOfEachType);
  });

  it('takes the author and the farm from the session, never from the request', async () => {
    const herd = new FakeHerd();
    const otherFarm = { userId: randomUUID(), farmId: randomUUID() };
    const { app } = appWith(herd, otherFarm);
    const forged = { ...aNote(), ...session };

    const response = await request(app)
      .post('/api/sync/push')
      .send({ operations: [forged], ...session });

    expect(response.status).toBe(200);
    expect(herd.received[0]?.context).toMatchObject(otherFarm);
    expect(herd.received[0]?.operation).not.toHaveProperty('farmId');
  });

  it('uses one UTC date for the whole request, even when midnight passes', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-26T23:59:59.900Z') });
    const herd = new FakeHerd(() => {
      vi.setSystemTime(new Date('2026-12-27T00:00:01.000Z'));
      return APPLIED;
    });
    const { app } = appWith(herd);

    const response = await request(app)
      .post('/api/sync/push')
      .send({ operations: [aNote(), aNote()] });

    expect(response.status).toBe(200);
    expect(herd.received.map(({ context }) => context.today)).toEqual(['2026-12-26', '2026-12-26']);
  });

  it('goes on after a refused operation', async () => {
    const herd = new FakeHerd(({ type }) =>
      type === 'undoExit' ? { status: 'rejected', code: 'RECORD_NOT_FOUND' } : APPLIED,
    );
    const { app } = appWith(herd);
    const [first, refused, last] = [aNote(), anUndoneExit(), aNote()];

    const response = await request(app)
      .post('/api/sync/push')
      .send({ operations: [first, refused, last] });

    expect(response.body).toEqual({
      results: [
        { operationId: first.id, status: 'applied', warnings: [] },
        { operationId: refused.id, status: 'rejected', code: 'RECORD_NOT_FOUND' },
        { operationId: last.id, status: 'applied', warnings: [] },
      ],
    });
  });

  it('sends the warnings of an applied operation', async () => {
    const warnings = [{ code: 'EAR_TAG_TAKEN' as const, animalId: randomUUID() }];
    const { app } = appWith(new FakeHerd(() => ({ status: 'applied', warnings })));
    const note = aNote();

    const response = await request(app)
      .post('/api/sync/push')
      .send({ operations: [note] });

    expect(pushResponseSchema.parse(response.body)).toEqual({
      results: [{ operationId: note.id, status: 'applied', warnings }],
    });
  });

  it.each([
    ['an unknown type', { ...aNote(), type: 'sellFarm' }],
    ['no type', { id: randomUUID() }],
    ['invalid data', aNote('')],
  ])('refuses alone an operation with %s', async (_case, invalid) => {
    const herd = new FakeHerd();
    const { app } = appWith(herd);
    const [first, last] = [aNote(), aNote()];

    const response = await request(app)
      .post('/api/sync/push')
      .send({ operations: [first, invalid, last] });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      results: [
        { operationId: first.id, status: 'applied', warnings: [] },
        { operationId: invalid.id, status: 'rejected', code: 'INVALID_OPERATION' },
        { operationId: last.id, status: 'applied', warnings: [] },
      ],
    });
    expect(herd.received.map(({ operation }) => operation)).toEqual([first, last]);
  });

  it.each([
    ['no body', undefined],
    ['no operations', { operations: [] }],
    ['more than 50 operations', { operations: Array.from({ length: 51 }, () => aNote()) }],
    ['an operation without id', { operations: [aNote(), { type: 'registerNote' }] }],
  ])('refuses the whole request with %s', async (_case, body) => {
    const herd = new FakeHerd();
    const { app } = appWith(herd);

    const response = await request(app).post('/api/sync/push').send(body);

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ code: 'VALIDATION_FAILED' });
    expect(herd.received).toEqual([]);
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

describe('unexpected failure in a push (integration)', () => {
  /** The second line looks like a line of the stack. */
  const SECRET_LINES = ['Vendida por 3 mil', '    at the fair (João:1:2)'];
  const SECRET = SECRET_LINES.join('\n');

  const herdFailingOn = (failingId: string) =>
    new FakeHerd(({ id }) => {
      if (id === failingId) throw new DatabaseFailure(SECRET);
      return APPLIED;
    });

  it('answers 500, keeps the earlier operations and does not try the later ones', async () => {
    const [first, failing, last] = [aNote(), aNote(SECRET), aNote()];
    const herd = herdFailingOn(failing.id);
    const { app } = appWith(herd);

    const response = await request(app)
      .post('/api/sync/push')
      .send({ operations: [first, failing, last] });

    expect(response.status).toBe(500);
    expect(response.body).toMatchObject({ code: 'INTERNAL_SERVER_ERROR' });
    expect(herd.received.map(({ operation }) => operation)).toEqual([first]);
  });

  it('logs the id and the type of the operation, and why it failed', async () => {
    const failing = aNote(SECRET);
    const { app, lines } = appWith(herdFailingOn(failing.id));

    await request(app)
      .post('/api/sync/push')
      .send({ operations: [failing] });

    expect(lines.find(({ msg }) => msg === 'operation failed')).toMatchObject({
      operationId: failing.id,
      operationType: 'registerNote',
      err: {
        code: '23514',
        constraint: 'notes_body_check',
        stack: expect.stringContaining('sync-push.integration.test.ts') as unknown,
      },
    });
  });

  it('never logs or answers the data of the operation', async () => {
    const failing = aNote(SECRET);
    const { app, lines } = appWith(herdFailingOn(failing.id));

    const response = await request(app)
      .post('/api/sync/push')
      .send({ operations: [failing] });

    expect(JSON.stringify(lines)).toContain('operation failed');
    for (const secret of SECRET_LINES) {
      expect(JSON.stringify(lines)).not.toContain(secret);
      expect(response.text).not.toContain(secret);
    }
    expect(JSON.stringify(lines)).not.toContain(failing.data.noteId);
  });
});

describe('size of a push (integration)', () => {
  /** A control character takes the most bytes: JSON writes it as a 6-byte escape. */
  const WIDEST = String.fromCharCode(1);
  const largestBatch = (character: string) => ({
    operations: Array.from({ length: 50 }, () => aNote(character.repeat(5_000))),
  });

  let server: ReturnType<typeof createTestServer>;

  beforeAll(() => {
    server = createTestServer();
  });

  afterAll(async () => {
    await server.stop();
  });

  it.each([
    ['plain letters', 'a'],
    ['accents', 'ã'],
    ['the widest characters', WIDEST],
  ])('applies 50 operations with the longest notes, in %s', async (_case, character) => {
    const herd = new FakeHerd();
    const { app } = appWith(herd);
    const batch = largestBatch(character);

    const response = await request(app).post('/api/sync/push').send(batch);

    expect(response.status).toBe(200);
    expect(herd.received.map(({ operation }) => operation)).toEqual(batch.operations);
  });

  // Whatever the app answers without a session, it must have accepted the size.
  it('fits the largest batch in the limit of the app', async () => {
    const batch = largestBatch(WIDEST);

    const response = await request(server.app).post('/api/sync/push').send(batch);

    expect(JSON.stringify(batch).length).toBeGreaterThan(1_500_000);
    expect(response.status).not.toBe(413);
    expect(response.status).toBeLessThan(500);
  });

  it('refuses a push above 2 MB with a 413 problem', async () => {
    const response = await request(server.app)
      .post('/api/sync/push')
      .send({ operations: [aNote('a'.repeat(2 * 1024 * 1024))] });

    expect(response.status).toBe(413);
    expect(response.body).toMatchObject({ code: 'PAYLOAD_TOO_LARGE' });
  });

  it('keeps the smaller limit on the other routes', async () => {
    const batch = largestBatch('a');

    const response = await request(server.app).post('/api/sync/pull').send(batch);

    expect(response.status).toBe(413);
  });
});
