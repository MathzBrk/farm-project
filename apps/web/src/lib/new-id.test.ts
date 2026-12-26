import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { newId } from './new-id';

describe('newId', () => {
  it('is a valid UUID, different every time', () => {
    const ids = Array.from({ length: 100 }, newId);

    expect(z.array(z.uuidv4()).safeParse(ids).success).toBe(true);
    expect(new Set(ids).size).toBe(100);
  });
});
