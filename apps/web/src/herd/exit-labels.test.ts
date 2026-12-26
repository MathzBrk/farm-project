import type { Exit } from '@family-herd/domain/herd';
import { describe, expect, it } from 'vitest';

import { exitDetails } from './exit-labels';

const left = {
  leftOn: '2026-06-30',
  registeredBy: 'junior',
  registeredAt: '2026-06-30T12:00:00.000Z',
};
const sold = (salePriceInCents: number | null, buyer: string | null): Exit => ({
  reason: 'sold',
  salePriceInCents,
  buyer,
  ...left,
});

describe('exitDetails', () => {
  it.each([
    [sold(480_000, 'o vizinho'), 'R$ 4.800, para o vizinho'],
    [sold(480_000, null), 'R$ 4.800'],
    [sold(null, 'o vizinho'), 'para o vizinho'],
    [sold(null, null), null],
    [{ reason: 'died', deathCause: 'Cobra', ...left } satisfies Exit, 'Cobra'],
    [{ reason: 'died', deathCause: null, ...left } satisfies Exit, null],
  ])('tells only what is known', (exit, details) => {
    const result = exitDetails(exit);

    expect(result).toBe(details);
  });
});
