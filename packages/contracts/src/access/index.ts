import { z } from 'zod';

import { id } from '../sync/fields';

/** Long enough for any link or code; a longer one is not worth looking up. */
const MAX_SECRET = 200;
const secret = z.string().min(1).max(MAX_SECRET);

/** People type the code as they read it: any case, with spaces or a hyphen. */
const code = secret.transform((typed) => typed.replaceAll(/[\s-]/g, '').toUpperCase());

/**
 * `POST /api/access/sign-in`, with the token of the link or the short code. A wrong one is not
 * a validation error: it gets the same 401 as an expired or used one.
 */
export const signInRequestSchema = z.union([
  z.strictObject({ link: secret }),
  z.strictObject({ code }),
]);

export type SignInRequest = z.infer<typeof signInRequestSchema>;

const named = z.object({ id, name: z.string() });

export const signInResponseSchema = z.object({
  /** Sent back as `Authorization: Bearer <token>`. The server cannot show it again. */
  token: z.string(),
  /** The phone compares it with the author of its queue before sending anything. */
  person: named,
  farm: named,
});

export type SignInResponse = z.infer<typeof signInResponseSchema>;
