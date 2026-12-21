import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import type { PrismaClient } from '../src/generated/prisma/client';
import { createTestPrisma, truncateAll } from './helpers/db';

const UUID_V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('prisma client against postgres (integration)', () => {
  let prisma: PrismaClient;

  beforeAll(() => {
    prisma = createTestPrisma();
  });

  beforeEach(async () => {
    await truncateAll(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('targets the test database, never the dev one', () => {
    expect(process.env.DATABASE_URL).toContain('/app_test');
  });

  it('inserts and reads a note with a database-generated UUID v7', async () => {
    const created = await prisma.note.create({ data: { title: 'hello' } });
    const found = await prisma.note.findUnique({ where: { id: created.id } });

    expect(created.id).toMatch(UUID_V7);
    expect(found).toMatchObject({ id: created.id, title: 'hello', content: null });
  });
});
