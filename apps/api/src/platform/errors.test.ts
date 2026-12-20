import { ErrorCode } from '@family-herd/contracts/errors';
import express, { json } from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import {
  createErrorHandler,
  HttpError,
  notFound,
  notFoundHandler,
  parse,
  validationFailed,
} from './errors';
import type { Logger } from './logger';

/** A tiny app whose single route throws `error`, with a fake request logger. */
function appThrowing(error: unknown, nodeEnv: 'development' | 'production') {
  const logError = vi.fn();
  const app = express();
  app.use((req, _res, next) => {
    req.log = { error: logError } as unknown as Logger;
    next();
  });
  app.post('/boom', json({ limit: '10b' }), () => {
    throw error;
  });
  app.use(notFoundHandler);
  app.use(createErrorHandler({ NODE_ENV: nodeEnv }));
  return { app, logError };
}

describe('createErrorHandler', () => {
  it('sends HttpErrors as problem documents without logging them', async () => {
    const { app, logError } = appThrowing(notFound('Cow', 'abc'), 'production');

    const response = await request(app).post('/boom');

    expect(response.status).toBe(404);
    expect(response.headers['content-type']).toMatch(/^application\/problem\+json/);
    expect(response.body).toEqual({
      type: 'about:blank',
      title: 'Not Found',
      status: 404,
      code: ErrorCode.NOT_FOUND,
      detail: 'Cow abc not found',
    });
    expect(logError).not.toHaveBeenCalled();
  });

  it('masks unexpected errors in production and logs the original', async () => {
    const failure = new Error('db exploded');
    const { app, logError } = appThrowing(failure, 'production');

    const response = await request(app).post('/boom');

    expect(response.status).toBe(500);
    expect(response.body).toMatchObject({
      code: ErrorCode.INTERNAL,
      detail: 'Internal server error',
    });
    expect(logError).toHaveBeenCalledWith({ err: failure }, expect.any(String));
  });

  it('keeps the real message outside production', async () => {
    const { app } = appThrowing(new Error('db exploded'), 'development');

    const response = await request(app).post('/boom');

    expect(response.body).toMatchObject({ status: 500, detail: 'db exploded' });
  });

  it('passes body-parser client errors through with a status-derived code', async () => {
    const { app, logError } = appThrowing(new Error('unreachable'), 'production');

    const tooLarge = await request(app)
      .post('/boom')
      .send({ padding: 'x'.repeat(64) });
    const malformed = await request(app)
      .post('/boom')
      .set('content-type', 'application/json')
      .send('{');

    expect(tooLarge.body).toMatchObject({ status: 413, code: 'PAYLOAD_TOO_LARGE' });
    expect(malformed.body).toMatchObject({ status: 400, code: 'BAD_REQUEST' });
    expect(logError).not.toHaveBeenCalled();
  });

  it('answers unknown routes with a 404 problem naming the route', async () => {
    const { app } = appThrowing(null, 'production');

    const response = await request(app).get('/nope');

    expect(response.status).toBe(404);
    expect(response.body).toMatchObject({
      code: ErrorCode.NOT_FOUND,
      detail: 'Route GET /nope not found',
    });
  });
});

describe('error helpers', () => {
  it('validationFailed maps zod issues to fields by path', () => {
    const schema = z.object({ title: z.string().min(1), meta: z.object({ tag: z.string() }) });
    const parsed = schema.safeParse({ title: '', meta: { tag: 1 } });
    if (parsed.success) throw new Error('expected validation to fail');

    const error = validationFailed(parsed.error);

    expect(error).toBeInstanceOf(HttpError);
    expect(error.status).toBe(400);
    expect(error.code).toBe(ErrorCode.VALIDATION_FAILED);
    expect(error.fields).toEqual({
      title: [expect.any(String)],
      'meta.tag': [expect.any(String)],
    });
  });

  it('parse returns the parsed value or throws VALIDATION_FAILED', () => {
    const schema = z.object({ n: z.coerce.number() });

    expect(parse(schema, { n: '2' })).toEqual({ n: 2 });
    expect(() => parse(schema, { n: 'x' })).toThrow(HttpError);
  });

  it('notFound names the entity and id', () => {
    const error = notFound('Cow', 'abc');

    expect(error.message).toBe('Cow abc not found');
    expect(error.status).toBe(404);
  });
});
