import { Router } from 'express';

/** Mounts every module under /api. Add one `router.use` line per module. */
export function createApiRouter() {
  return Router();
}
