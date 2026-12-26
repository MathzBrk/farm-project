import { describe, expect, it } from 'vitest';

import {
  ageOf,
  aroundDate,
  dayAndMonth,
  fullDate,
  greetingAt,
  localDateOf,
  shortDate,
  weekdayAndDay,
} from './dates';

const TODAY = '2026-12-14';

describe('localDateOf', () => {
  it.each([
    [new Date(2026, 11, 14, 23, 59), '2026-12-14'],
    [new Date(2026, 0, 5, 0, 1), '2026-01-05'],
  ])('reads the day of the phone, not the day in London', (now, day) => {
    const result = localDateOf(now);

    expect(result).toBe(day);
  });
});

describe('greetingAt', () => {
  it.each([
    [5, 'Bom dia'],
    [11, 'Bom dia'],
    [12, 'Boa tarde'],
    [18, 'Boa noite'],
    [4, 'Boa noite'],
  ])('at %i o’clock is "%s"', (hour, greeting) => {
    const result = greetingAt(new Date(2026, 11, 14, hour));

    expect(result).toBe(greeting);
  });
});

describe('dates in plain words', () => {
  it.each([
    [weekdayAndDay, TODAY, 'Segunda, 14 de dezembro'],
    [weekdayAndDay, '2026-12-12', 'Sábado, 12 de dezembro'],
    [dayAndMonth, '2026-12-01', '1 de dezembro'],
    [fullDate, '2026-03-05', '05/03/2026'],
    [aroundDate, '2026-12-15', 'por volta de 15 de dez.'],
    [aroundDate, '2027-05-01', 'por volta de 1 de mai.'],
  ])('%o writes %s as %s', (write, date, words) => {
    const result = write(date);

    expect(result).toBe(words);
  });

  it.each([
    ['2026-03-05', '05/03'],
    ['2025-03-05', '05/03/2025'],
  ])('leaves out only the current year: %s is %s', (date, words) => {
    const result = shortDate(date, TODAY);

    expect(result).toBe(words);
  });
});

describe('ageOf', () => {
  it.each([
    ['2026-12-14', TODAY, 'menos de 1 mês'],
    ['2026-11-15', TODAY, 'menos de 1 mês'],
    ['2026-11-14', TODAY, '1 mês'],
    ['2026-01-20', TODAY, '10 meses'],
    ['2025-12-15', TODAY, '11 meses'],
    ['2025-12-14', TODAY, '1 ano'],
    ['2024-12-15', TODAY, '1 ano'],
    ['2019-03-12', TODAY, '7 anos'],
    ['2024-02-29', '2026-02-28', '1 ano'],
    ['2024-02-29', '2026-03-01', '2 anos'],
    ['2024-02-29', '2028-02-29', '4 anos'],
  ])('of an animal born on %s is, on %s, %s', (bornOn, today, age) => {
    const result = ageOf(bornOn, today);

    expect(result).toBe(age);
  });
});
