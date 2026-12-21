import { afterAll, describe, expect, it } from 'vitest';

import { createPrisma } from '../src/db';
import type { PrismaClient } from '../src/generated/prisma/client';
import { createMemoryLogger } from './helpers/memory-logger';

function databaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set');
  return url;
}

describe('createPrisma (integration)', () => {
  const clients: PrismaClient[] = [];

  afterAll(async () => {
    await Promise.all(clients.map((client) => client.$disconnect()));
  });

  it('forwards queries to the logger at debug level with their duration', async () => {
    const { logger, lines } = createMemoryLogger('debug');
    const prisma = createPrisma({ DATABASE_URL: databaseUrl() }, logger);
    clients.push(prisma);

    await prisma.$queryRaw`SELECT 1`;

    const queryLog = lines.find((line) => line.msg === 'prisma query');
    expect(queryLog?.level).toBe(20);
    expect(typeof queryLog?.query).toBe('string');
    expect(typeof queryLog?.durationMs).toBe('number');
  });

  it('does not log queries when the level is info', async () => {
    const { logger, lines } = createMemoryLogger('info');
    const prisma = createPrisma({ DATABASE_URL: databaseUrl() }, logger);
    clients.push(prisma);

    await prisma.$queryRaw`SELECT 1`;

    expect(lines.filter((line) => line.msg === 'prisma query')).toHaveLength(0);
  });
});
