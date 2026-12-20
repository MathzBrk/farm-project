import express from 'express';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';

import { createHealthRouter } from '../src/http/health';
import { Database } from '../src/platform/database';
import { createMemoryLogger } from './helpers/memory-logger';

function appWith(databaseUrl: string) {
  const { logger, lines } = createMemoryLogger('warn');
  const database = new Database({ DATABASE_URL: databaseUrl }, logger);
  const app = express().use(createHealthRouter({ database, logger }));
  return { app, database, lines };
}

describe('health routes (integration)', () => {
  const databases: Database[] = [];
  const liveUrl = process.env.DATABASE_URL ?? '';
  // Nothing listens on port 1, so connections are refused immediately
  const deadUrl = 'postgresql://postgres:postgres@127.0.0.1:1/app_test';

  afterAll(async () => {
    await Promise.all(databases.map((database) => database.close()));
  });

  it('GET /healthz answers 200 whenever the process is up', async () => {
    const { app, database } = appWith(deadUrl);
    databases.push(database);

    const response = await request(app).get('/healthz');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
  });

  it('GET /readyz answers 200 when the database responds', async () => {
    const { app, database } = appWith(liveUrl);
    databases.push(database);

    const response = await request(app).get('/readyz');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ready' });
  });

  it('GET /readyz answers 503 quickly and logs a warning when the database is down', async () => {
    const { app, database, lines } = appWith(deadUrl);
    databases.push(database);

    const started = Date.now();
    const response = await request(app).get('/readyz');

    expect(response.status).toBe(503);
    expect(response.body).toEqual({ status: 'unavailable' });
    expect(Date.now() - started).toBeLessThan(3_000);
    expect(lines.some((line) => line.level === 40)).toBe(true);
  });
});
