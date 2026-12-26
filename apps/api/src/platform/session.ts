import type { Response } from 'express';

/** Who is asking, and for which farm. It comes only from the session, never from the request body. */
export type Session = {
  userId: string;
  farmId: string;
};

export function setSession(res: Response, session: Session): void {
  res.locals.session = session;
}

/** Throws when the router was mounted without the session check: a mistake in the code, not a 401. */
export function sessionOf(res: Response): Session {
  const session = res.locals.session as Session | undefined;
  if (!session) throw new Error('No session: mount the session check before this router');
  return session;
}
