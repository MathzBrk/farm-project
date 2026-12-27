import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { newId } from './new-id';

describe('newId', () => {
  it('is a valid UUIDv7, different every time', () => {
    const ids = Array.from({ length: 100 }, newId);

    expect(z.array(z.uuidv7()).parse(ids)).toEqual(ids);
    expect(new Set(ids).size).toBe(100);
  });

  it('sorts by the time it was made', () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-14T08:00:00.000Z') });
    const earlier = newId();
    vi.setSystemTime(new Date('2026-12-14T08:00:00.001Z'));

    const later = newId();

    expect(later > earlier).toBe(true);
  });
});
