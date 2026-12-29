import { ErrorCode } from '@family-herd/contracts/errors';
import { rateLimit } from 'express-rate-limit';

import { HttpError } from '../../../platform/errors';

/**
 * Makes guessing a code hopeless: ten wrong attempts per address in 15 minutes. The count is
 * in memory, which is enough for one API process on a server, and starts again when it restarts.
 * The app must set `trust proxy` to 1: otherwise everyone behind the proxy shares one address, and
 * ten wrong attempts by anyone lock everybody out.
 */
export function limitWrongAttempts() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    skipSuccessfulRequests: true,
    // Only a wrong link or code counts, not a malformed request or a failure of the server.
    requestWasSuccessful: (_req, res) => res.statusCode !== 401,
    // Adds Retry-After to the 429.
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, _res, next) => {
      next(new HttpError(429, ErrorCode.TOO_MANY_REQUESTS, 'Too many wrong attempts'));
    },
  });
}
