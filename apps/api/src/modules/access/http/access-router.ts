import { signInRequestSchema } from '@family-herd/contracts/access';
import { ErrorCode } from '@family-herd/contracts/errors';
import { Router } from 'express';

import { HttpError, parse } from '../../../platform/errors';
import type { SignIn } from '../application/use-cases/sign-in';
import { limitWrongAttempts } from './limit-wrong-attempts';

/** The only route of the API that needs no session. */
export function createAccessRouter({ signIn }: { signIn: SignIn }) {
  const router = Router();

  router.post('/access/sign-in', limitWrongAttempts(), async (req, res) => {
    const request = parse(signInRequestSchema, req.body);
    const response = await signIn.execute(request);
    if (!response) {
      throw new HttpError(401, ErrorCode.UNAUTHENTICATED, 'This link or code does not work');
    }
    res.json(response);
  });

  return router;
}
