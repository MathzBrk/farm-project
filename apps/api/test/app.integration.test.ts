import { ErrorCode } from '@family-herd/contracts/errors';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { truncateAll } from './helpers/db';
import { insertMember } from './helpers/records';
import { signedIn } from './helpers/sign-in';
import { createTestServer } from './helpers/test-server';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

describe('createApp (integration)', () => {
  let server: ReturnType<typeof createTestServer>;

  beforeAll(() => {
    server = createTestServer({ CORS_ORIGINS: 'http://allowed.test', BODY_LIMIT: '1kb' });
  });

  afterAll(async () => {
    await server.stop();
  });

  it('echoes an incoming x-request-id and generates a UUID when absent', async () => {
    const echoed = await request(server.app).get('/healthz').set('x-request-id', 'abc-123');
    const generated = await request(server.app).get('/healthz');

    expect(echoed.headers['x-request-id']).toBe('abc-123');
    expect(generated.headers['x-request-id']).toMatch(UUID);
  });

  it('sets security headers (helmet) and hides x-powered-by', async () => {
    const response = await request(server.app).get('/healthz');

    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['strict-transport-security']).toBeDefined();
    expect(response.headers['x-powered-by']).toBeUndefined();
  });

  it('allows only configured CORS origins', async () => {
    const allowed = await request(server.app).get('/api/nope').set('Origin', 'http://allowed.test');
    const denied = await request(server.app).get('/api/nope').set('Origin', 'http://evil.test');

    expect(allowed.headers['access-control-allow-origin']).toBe('http://allowed.test');
    expect(denied.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('rejects bodies above BODY_LIMIT with a 413 problem', async () => {
    const response = await request(server.app)
      .post('/api/nope')
      .send({ content: 'x'.repeat(2_048) });

    expect(response.status).toBe(413);
    expect(response.body).toMatchObject({ code: 'PAYLOAD_TOO_LARGE' });
  });

  it('rejects malformed JSON with a 400 problem', async () => {
    const response = await request(server.app)
      .post('/api/nope')
      .set('content-type', 'application/json')
      .send('{"title":');

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ code: 'BAD_REQUEST' });
  });

  it('answers unknown routes with a 404 problem', async () => {
    const response = await request(server.app).get('/nope');

    expect(response.status).toBe(404);
    expect(response.headers['content-type']).toMatch(/^application\/problem\+json/);
    expect(response.body).toMatchObject({ code: 'NOT_FOUND' });
  });

  it('redacts the Authorization header in HTTP logs', async () => {
    await request(server.app).get('/readyz').set('Authorization', 'Bearer top-secret');

    const logged = JSON.stringify(server.lines);
    expect(logged).toContain('[Redacted]');
    expect(logged).not.toContain('top-secret');
  });
});

describe('session of the API (integration)', () => {
  let server: ReturnType<typeof createTestServer>;

  beforeAll(() => {
    server = createTestServer();
  });
  beforeEach(() => truncateAll(server.database));
  afterAll(() => server.stop());

  it.each([
    ['get', '/api/sync/pull'],
    ['post', '/api/sync/push'],
    ['get', '/api/nope'],
  ] as const)('answers 401 without a session (%s %s)', async (method, path) => {
    const response = await request(server.app)[method](path);

    expect(response.status).toBe(401);
    expect(response.headers['content-type']).toMatch(/^application\/problem\+json/);
    expect(response.body).toMatchObject({ code: ErrorCode.UNAUTHENTICATED });
  });

  it('answers 404 to an unknown route of the API with a session', async () => {
    const phone = await signedIn(server, await insertMember(server.database));

    const response = await request(server.app).get('/api/nope').set('Authorization', phone);

    expect(response.status).toBe(404);
    expect(response.body).toMatchObject({ code: ErrorCode.NOT_FOUND });
  });

  describe('after ten wrong sign-in attempts of one phone, behind the proxy', () => {
    const attempt = { code: 'WRONG' };

    // The limit is counted in the memory of the app, so each test needs a new one.
    beforeEach(async () => {
      await server.stop();
      server = createTestServer();
      for (let count = 0; count < 10; count++) {
        await request(server.app)
          .post('/api/access/sign-in')
          .set('X-Forwarded-For', '203.0.113.1')
          .send(attempt)
          .expect(401);
      }
    });

    it('blocks that phone', async () => {
      const response = await request(server.app)
        .post('/api/access/sign-in')
        .set('X-Forwarded-For', '203.0.113.1')
        .send(attempt);

      expect(response.status).toBe(429);
    });

    it('still answers another phone', async () => {
      const response = await request(server.app)
        .post('/api/access/sign-in')
        .set('X-Forwarded-For', '203.0.113.2')
        .send(attempt);

      expect(response.status).toBe(401);
    });
  });
});

describe('unexpected errors (integration)', () => {
  /** The real app plus a route that throws, moved ahead of the 404 and error handlers. */
  async function failWith(nodeEnv: 'development' | 'production') {
    const { app, stop } = createTestServer({ NODE_ENV: nodeEnv });
    app.get('/boom', () => {
      throw new Error('db exploded');
    });
    const { stack } = app.router;
    stack.splice(-2, 0, ...stack.splice(-1));
    try {
      return await request(app).get('/boom');
    } finally {
      await stop();
    }
  }

  it('hides the message from clients in production', async () => {
    const response = await failWith('production');

    expect(response.status).toBe(500);
    expect(response.body).toMatchObject({
      code: ErrorCode.INTERNAL,
      detail: 'Internal server error',
    });
  });

  it('shows the message in development', async () => {
    const response = await failWith('development');

    expect(response.status).toBe(500);
    expect(response.body).toMatchObject({ detail: 'db exploded' });
  });
});
