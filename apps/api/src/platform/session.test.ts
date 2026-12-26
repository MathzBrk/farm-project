import type { Response } from 'express';
import { describe, expect, it } from 'vitest';

import { sessionOf, setSession } from './session';

const aResponse = () => ({ locals: {} }) as Response;

describe('sessionOf', () => {
  it('returns the session stored for this response', () => {
    const res = aResponse();
    setSession(res, { userId: 'maria', farmId: 'boa-vista' });

    const session = sessionOf(res);

    expect(session).toEqual({ userId: 'maria', farmId: 'boa-vista' });
  });

  it('throws when nothing checked the session', () => {
    const res = aResponse();

    expect(() => sessionOf(res)).toThrow('No session');
  });
});
