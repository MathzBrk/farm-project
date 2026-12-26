import { describe, expect, it } from 'vitest';

import { centsOf, priceLabel } from './money';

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

describe('centsOf', () => {
  it.each([
    ['4800', 480_000],
    ['4.800', 480_000],
    ['4.800,5', 480_050],
    [' 4800,05 ', 480_005],
    ['', null],
    ['cinco mil', undefined],
    ['48.5', undefined],
    ['-10', undefined],
  ])('reads "%s"', (typed, cents) => {
    const result = centsOf(typed);

    expect(result).toBe(cents);
  });
});
