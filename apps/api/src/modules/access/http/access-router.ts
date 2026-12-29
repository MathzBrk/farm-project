import { signInRequestSchema } from '@family-herd/contracts/access';
import { ErrorCode } from '@family-herd/contracts/errors';
import { Router } from 'express';

import { HttpError, parse } from '../../../platform/errors';
import type { SignIn } from '../application/use-cases/sign-in';
import { type AttemptCounter, limitAttemptsByCounter } from './limit-attempts-by-counter';
import { limitWrongAttempts } from './limit-wrong-attempts';

type Deps = { signIn: SignIn; signInAttempts?: AttemptCounter | undefined };

/** The only route of the API that needs no session. */
export function createAccessRouter({ signIn, signInAttempts }: Deps) {
  const router = Router();
  const limit = signInAttempts ? limitAttemptsByCounter(signInAttempts) : limitWrongAttempts();

  router.post('/access/sign-in', limit, async (req, res) => {
    const request = parse(signInRequestSchema, req.body);
    const response = await signIn.execute(request);
    if (!response) {
      throw new HttpError(401, ErrorCode.UNAUTHENTICATED, 'This link or code does not work');
    }
    res.json(response);
  });

  return router;
}
