import { ErrorCode } from '@family-herd/contracts/errors';
import type { RequestHandler } from 'express';

import { HttpError } from '../../../platform/errors';
import { setSession } from '../../../platform/session';
import type { CheckSession } from '../application/use-cases/check-session';

/** Stops a request without a valid session, and tells the next routers who is asking. */
export function createRequireSession({
  checkSession,
}: {
  checkSession: CheckSession;
}): RequestHandler {
  return async (req, res, next) => {
    const token = /^Bearer (\S+)$/i.exec(req.headers.authorization ?? '')?.[1];
    const session = token === undefined ? undefined : await checkSession.execute({ token });
    if (!session) {
      res.set('WWW-Authenticate', 'Bearer');
      throw new HttpError(401, ErrorCode.UNAUTHENTICATED, 'Sign in to continue');
    }
    setSession(res, session);
    next();
  };
}
