import { ErrorCode } from '@family-herd/contracts/errors';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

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
    const response = await request(server.app).get('/api/nope');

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
