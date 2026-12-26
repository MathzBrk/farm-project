import { describe, expect, it } from 'vitest';

import {
  ageOf,
  aroundDate,
  dayAndMonth,
  fullDate,
  localDateOf,
  shortDate,
  weekdayAndDay,
} from './dates';

const TODAY = '2026-12-14';

describe('dates', () => {
  it('reads the day of the phone, not the day in London', () => {
    expect(localDateOf(new Date(2026, 11, 14, 23, 59))).toBe('2026-12-14');
    expect(localDateOf(new Date(2026, 0, 5, 0, 1))).toBe('2026-01-05');
  });

  it('writes a day in plain words', () => {
    expect(weekdayAndDay(TODAY)).toBe('Segunda, 14 de dezembro');
    expect(weekdayAndDay('2026-12-12')).toBe('Sábado, 12 de dezembro');
    expect(dayAndMonth('2026-12-01')).toBe('1 de dezembro');
    expect(fullDate('2026-03-05')).toBe('05/03/2026');
  });

  it('leaves the current year out of a short date', () => {
    expect(shortDate('2026-03-05', TODAY)).toBe('05/03');
    expect(shortDate('2025-03-05', TODAY)).toBe('05/03/2025');
  });

  it('writes a calving date as an estimate', () => {
    expect(aroundDate('2026-12-15')).toBe('por volta de 15 de dez.');
    expect(aroundDate('2027-05-01')).toBe('por volta de 1 de mai.');
  });
});

describe('ageOf', () => {
  it.each([
    ['2026-12-14', 'menos de 1 mês'],
    ['2026-11-15', 'menos de 1 mês'],
    ['2026-11-14', '1 mês'],
    ['2026-01-20', '10 meses'],
    ['2025-12-15', '11 meses'],
    ['2025-12-14', '1 ano'],
    ['2024-12-15', '1 ano'],
    ['2019-03-12', '7 anos'],
  ])('of an animal born on %s is %s', (bornOn, age) => {
    expect(ageOf(bornOn, TODAY)).toBe(age);
  });

  it('counts the birthday of February 29 from March 1 in other years', () => {
    expect(ageOf('2024-02-29', '2026-02-28')).toBe('1 ano');
    expect(ageOf('2024-02-29', '2026-03-01')).toBe('2 anos');
    expect(ageOf('2024-02-29', '2028-02-29')).toBe('4 anos');
  });
});
