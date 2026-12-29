import { ErrorCode } from '@family-herd/contracts/errors';
import type { RequestHandler } from 'express';
import { ipKeyGenerator } from 'express-rate-limit';

import { HttpError } from '../../../platform/errors';

/** The rate limit of Cloudflare Workers. `wrangler.jsonc` says how many and in how long. */
export type AttemptCounter = {
  limit: (options: { key: string }) => Promise<{ success: boolean }>;
};

/** The period in `wrangler.jsonc`. */
const PERIOD_SECONDS = 60;

/**
 * The limit of attempts on Cloudflare Workers, where there may be many copies of the API and none
 * can count alone. It counts right attempts too, because the counter cannot be asked without
 * counting. Cloudflare writes `cf-connecting-ip` itself, so the phone cannot make it up.
 */
export function limitAttemptsByCounter(counter: AttemptCounter): RequestHandler {
  return async (req, res, next) => {
    // An IPv6 phone can change the end of its address, so only the network counts.
    const key = ipKeyGenerator(req.get('cf-connecting-ip') ?? 'unknown');
    const { success } = await counter.limit({ key });
    if (!success) {
      res.set('Retry-After', String(PERIOD_SECONDS));
      throw new HttpError(429, ErrorCode.TOO_MANY_REQUESTS, 'Too many attempts');
    }
    next();
  };
}
