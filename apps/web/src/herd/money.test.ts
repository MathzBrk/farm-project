import { describe, expect, it } from 'vitest';

import { priceLabel } from './money';

describe('priceLabel', () => {
  it.each([
    [480_000, 'R$ 4.800'],
    [480_050, 'R$ 4.800,50'],
    [0, 'R$ 0'],
  ])('writes %i cents as %s', (cents, label) => {
    const result = priceLabel(cents);

    expect(result).toBe(label);
  });
});
