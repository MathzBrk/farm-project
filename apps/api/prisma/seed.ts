// Idempotent sample data: fixed ids + upsert, so re-running never duplicates notes.
import { PrismaPg } from '@prisma/adapter-pg';

import { PrismaClient } from '../src/generated/prisma/client';
import { loadEnv } from '../src/platform/env';
import { createLogger } from '../src/platform/logger';

const NOTES = [
  {
    id: '01999a3e-0000-7000-8000-000000000001',
    title: 'Welcome to the template',
    content: 'This note comes from prisma/seed.ts.',
  },
  {
    id: '01999a3e-0000-7000-8000-000000000002',
    title: 'Remove the Note example',
    content: 'Follow docs/BOOTSTRAP.md when starting a real project.',
  },
];

const env = loadEnv();
const logger = createLogger({ level: env.LOG_LEVEL, pretty: env.NODE_ENV === 'development' });
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: env.DATABASE_URL }) });

try {
  for (const { id, ...data } of NOTES) {
    await prisma.note.upsert({ where: { id }, create: { id, ...data }, update: data });
  }
  logger.info({ count: NOTES.length }, 'seed complete');
} finally {
  await prisma.$disconnect();
}
