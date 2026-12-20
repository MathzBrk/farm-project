import express from 'express';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';

import { createPrisma } from '../src/db';
import type { PrismaClient } from '../src/generated/prisma/client';
import { createHealthRouter } from '../src/http/health';
import { createMemoryLogger } from './helpers/memory-logger';

function appWith(databaseUrl: string) {
  const { logger, lines } = createMemoryLogger('warn');
  const prisma = createPrisma({ DATABASE_URL: databaseUrl }, logger);
  const app = express().use(createHealthRouter({ prisma, logger }));
  return { app, prisma, lines };
}

describe('health routes (integration)', () => {
  const clients: PrismaClient[] = [];
  const liveUrl = process.env.DATABASE_URL ?? '';
  // Nothing listens on port 1, so connections are refused immediately
  const deadUrl = 'postgresql://postgres:postgres@127.0.0.1:1/app_test';

  afterAll(async () => {
    await Promise.all(clients.map((client) => client.$disconnect()));
  });

  it('GET /healthz answers 200 whenever the process is up', async () => {
    const { app, prisma } = appWith(deadUrl);
    clients.push(prisma);

    const response = await request(app).get('/healthz');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
  });

  it('GET /readyz answers 200 when the database responds', async () => {
    const { app, prisma } = appWith(liveUrl);
    clients.push(prisma);

    const response = await request(app).get('/readyz');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ready' });
  });

  it('GET /readyz answers 503 quickly and logs a warning when the database is down', async () => {
    const { app, prisma, lines } = appWith(deadUrl);
    clients.push(prisma);

    const started = Date.now();
    const response = await request(app).get('/readyz');

    expect(response.status).toBe(503);
    expect(response.body).toEqual({ status: 'unavailable' });
    expect(Date.now() - started).toBeLessThan(3_000);
    expect(lines.some((line) => line.level === 40)).toBe(true);
  });
});
