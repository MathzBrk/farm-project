import { describe, expect, it } from 'vitest';

import { addDays, daysBetween } from './local-date';

describe('addDays', () => {
  it.each([
    ['2026-01-31', 1, '2026-02-01', 'a month'],
    ['2026-12-31', 1, '2027-01-01', 'a year'],
    ['2028-02-28', 1, '2028-02-29', 'into February 29'],
    ['2027-02-28', 1, '2027-03-01', 'February in a common year'],
    ['2027-06-01', 285, '2028-03-12', 'a leap day'],
    ['2026-03-01', -1, '2026-02-28', 'backwards'],
  ])('%s plus %i days is %s (%s)', (date, days, expected) => {
    expect(addDays(date, days)).toBe(expected);
  });
});

describe('daysBetween', () => {
  it.each([
    ['2026-12-20', '2026-12-20', 0],
    ['2026-12-31', '2027-01-07', 7],
    ['2028-02-28', '2028-03-01', 2],
    ['2026-12-20', '2026-12-19', -1],
  ])('from %s to %s is %i', (from, to, expected) => {
    expect(daysBetween(from, to)).toBe(expected);
  });
});
