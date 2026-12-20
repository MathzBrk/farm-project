import { Router } from 'express';

import type { PrismaClient } from './generated/prisma/client';
import { createNoteRouter } from './modules/note/note.routes';

/** Mounts every module under /api. Add one `router.use` line per module. */
export function createApiRouter({ prisma }: { prisma: PrismaClient }) {
  const router = Router();
  router.use('/notes', createNoteRouter({ prisma }));
  return router;
}
