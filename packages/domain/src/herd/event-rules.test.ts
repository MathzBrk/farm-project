import { describe, expect, it } from 'vitest';

import type { HerdErrorCode } from './errors';
import { checkBreedingEvent, checkEventDate } from './event-rules';
import type { Exit } from './records';
import { anAnimal } from './records.fixture';

const TODAY = '2026-12-26';

const soldOn = (leftOn: string): Exit => ({
  reason: 'sold',
  leftOn,
  salePriceInCents: null,
  buyer: null,
  registeredBy: 'maria',
  registeredAt: '2026-12-26T12:00:00.000Z',
});

describe('checkEventDate', () => {
  it.each<[string, HerdErrorCode | null, string]>([
    ['2026-12-26', null, 'today'],
    ['2026-12-27', 'DATE_IN_FUTURE', 'tomorrow'],
    ['2020-03-10', null, 'the day it was born'],
    ['2020-03-09', 'DATE_OUT_OF_ORDER', 'the day before it was born'],
  ])('%s gives %s (%s)', (date, expected) => {
    expect(checkEventDate(anAnimal({ bornOn: '2020-03-10' }), date, TODAY)).toBe(expected);
  });

  it('accepts any past date when the birth is not known', () => {
    expect(checkEventDate(anAnimal({ bornOn: null }), '1990-01-01', TODAY)).toBeNull();
  });

  it.each<[string, HerdErrorCode | null, string]>([
    ['2026-06-01', null, 'the day it left'],
    ['2026-06-02', 'AFTER_EXIT', 'the day after it left'],
  ])('%s gives %s (%s)', (date, expected) => {
    expect(checkEventDate(anAnimal({ exit: soldOn('2026-06-01') }), date, TODAY)).toBe(expected);
  });
});

describe('checkBreedingEvent', () => {
  it('refuses a male', () => {
    expect(checkBreedingEvent(anAnimal({ sex: 'M' }), TODAY, TODAY)).toBe('NOT_FEMALE');
  });

  it('checks the date of a female', () => {
    expect(checkBreedingEvent(anAnimal(), TODAY, TODAY)).toBeNull();
    expect(checkBreedingEvent(anAnimal(), '2026-12-27', TODAY)).toBe('DATE_IN_FUTURE');
  });
});
