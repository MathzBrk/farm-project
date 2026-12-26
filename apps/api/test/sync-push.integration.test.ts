import { randomUUID } from 'node:crypto';

import { pushResponseSchema } from '@family-herd/contracts/sync';
import express, { json } from 'express';
import { pinoHttp } from 'pino-http';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { aNote, anUndoneExit, FakeHerd } from '../src/modules/sync/herd.fake';
import { createSyncModule } from '../src/modules/sync/sync.module';
import { createErrorHandler } from '../src/platform/errors';
import { type Session, setSession } from '../src/platform/session';
import { createMemoryLogger } from './helpers/memory-logger';
import { createTestServer } from './helpers/test-server';

const session: Session = { userId: randomUUID(), farmId: randomUUID() };

/** Only the pull reads the farm. */
const unused = () => Promise.reject(new Error('The push must not read the farm'));

/** The router as `routes.ts` mounts it, for someone who is already signed in. */
function appWith(herd: FakeHerd, signedIn: Session = session) {
  const { logger, lines } = createMemoryLogger();
  const app = express();
  app.use(pinoHttp({ logger }), json({ limit: '2mb' }), (_req, res, next) => {
    setSession(res, signedIn);
    next();
  });
  const { operations } = herd;
  const sync = createSyncModule({ operations, readHerd: unused, readFarm: unused, logger });
  app.use('/api', sync.router);
  app.use(createErrorHandler({ exposeDetails: true }));
  return { app, lines };
}

describe('POST /api/sync/push (integration)', () => {
  it('answers one result per operation, in the format of the contract', async () => {
    const warnings = [{ code: 'EAR_TAG_TAKEN' as const, animalId: randomUUID() }];
    const herd = new FakeHerd(({ type }) =>
      type === 'undoExit'
        ? { status: 'rejected', code: 'RECORD_NOT_FOUND' }
        : { status: 'applied', warnings },
    );
    const { app } = appWith(herd);
    const [applied, refused] = [aNote(), anUndoneExit()];

    const response = await request(app)
      .post('/api/sync/push')
      .send({ operations: [applied, refused] });

    expect(response.status).toBe(200);
    expect(pushResponseSchema.parse(response.body)).toEqual({
      results: [
        { operationId: applied.id, status: 'applied', warnings },
        { operationId: refused.id, status: 'rejected', code: 'RECORD_NOT_FOUND' },
      ],
    });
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

describe('unexpected failure in a push (integration)', () => {
  const SECRET = 'Vendida por 3 mil';

  it('answers 200 with the results of what came before the failure', async () => {
    const [first, failing, last] = [aNote(), aNote(SECRET), aNote()];
    const herd = new FakeHerd(({ id }) => {
      if (id === failing.id) throw new Error('connection lost');
      return { status: 'applied', warnings: [] };
    });
    const { app } = appWith(herd);

    const response = await request(app)
      .post('/api/sync/push')
      .send({ operations: [first, failing, last] });

    expect(response.status).toBe(200);
    expect(pushResponseSchema.parse(response.body)).toEqual({
      results: [{ operationId: first.id, status: 'applied', warnings: [] }],
    });
  });

  it('answers 500 when the first operation fails, without its data in the answer or in any log', async () => {
    const failing = aNote(SECRET);
    const herd = new FakeHerd(() => {
      throw new Error(`invalid value: "${SECRET}"`);
    });
    const { app, lines } = appWith(herd);

    const response = await request(app)
      .post('/api/sync/push')
      .send({ operations: [failing] });

    expect(response.status).toBe(500);
    expect(response.body).toMatchObject({ code: 'INTERNAL_SERVER_ERROR' });
    expect(response.text).not.toContain(SECRET);
    expect(JSON.stringify(lines)).toContain('unhandled error');
    expect(JSON.stringify(lines)).not.toContain(SECRET);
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
