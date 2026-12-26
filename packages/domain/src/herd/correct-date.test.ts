import { describe, expect, it } from 'vitest';

import { correctEventDate, type DatedTarget } from './correct-date';
import type { HerdErrorCode } from './errors';
import type { AnimalRecords } from './records';
import {
  aCalf,
  aCalving,
  aLoss,
  anAnimal,
  anInsemination,
  aPregnancy,
  aWeaning,
  recordsOf,
  soldOn,
  TODAY,
} from './records.fixture';

// Insemination 2026-01-10, pregnancy 2026-03-10, then a loss 2026-05-10 or a calving 2026-10-20.
const inseminations = [anInsemination()];
const pregnancies = [aPregnancy()];
const lost = recordsOf({ inseminations, pregnancies, pregnancyLosses: [aLoss()] });
const calved = recordsOf({ inseminations, pregnancies, calvings: [aCalving()] });

const insemination = (cow: AnimalRecords): DatedTarget => ({
  recordType: 'insemination',
  record: anInsemination(),
  cow,
});
const pregnancy = (cow: AnimalRecords): DatedTarget => ({
  recordType: 'pregnancy',
  record: aPregnancy(),
  cow,
});
const loss: DatedTarget = { recordType: 'pregnancyLoss', record: aLoss(), cow: lost };
const calving = (...calves: AnimalRecords[]): DatedTarget => ({
  recordType: 'calving',
  record: aCalving(),
  cow: calved,
  calves,
});
const weaning: DatedTarget = {
  recordType: 'weaning',
  record: aWeaning(),
  calf: recordsOf({ animal: aCalf({ bornOn: '2026-02-01' }) }),
};
const calfWith = (records: Partial<AnimalRecords>) => recordsOf({ animal: aCalf(), ...records });

describe('correctEventDate', () => {
  it.each<[DatedTarget, string, object]>([
    [insemination(calved), '2026-03-10', { occurredOn: '2026-03-10' }],
    [pregnancy(calved), '2026-01-10', { confirmedOn: '2026-01-10' }],
    [loss, '2026-03-10', { occurredOn: '2026-03-10' }],
    [weaning, '2026-02-01', { occurredOn: '2026-02-01' }],
  ])('moves the date of $recordType', (target, date, changed) => {
    expect(correctEventDate(target, date, TODAY)).toEqual({
      ok: true,
      value: { recordType: target.recordType, record: { ...target.record, ...changed } },
    });
  });

  it('moves the birth of the calves with their calving', () => {
    expect(correctEventDate(calving(calfWith({})), '2026-10-25', TODAY)).toEqual({
      ok: true,
      value: {
        recordType: 'calving',
        record: aCalving({ occurredOn: '2026-10-25' }),
        calves: [aCalf({ bornOn: '2026-10-25' })],
      },
    });
  });

  it.each<[string, DatedTarget, string, HerdErrorCode]>([
    [
      'an insemination after its pregnancy',
      insemination(calved),
      '2026-03-11',
      'DATE_OUT_OF_ORDER',
    ],
    [
      'an insemination after its calving',
      insemination(recordsOf({ inseminations, calvings: [aCalving()] })),
      '2026-10-21',
      'DATE_OUT_OF_ORDER',
    ],
    ['a pregnancy before its insemination', pregnancy(calved), '2026-01-09', 'DATE_OUT_OF_ORDER'],
    ['a pregnancy after its loss', pregnancy(lost), '2026-05-11', 'DATE_OUT_OF_ORDER'],
    ['a pregnancy after its calving', pregnancy(calved), '2026-10-21', 'DATE_OUT_OF_ORDER'],
    ['a loss before its pregnancy', loss, '2026-03-09', 'DATE_OUT_OF_ORDER'],
    ['a calving before its pregnancy', calving(), '2026-03-09', 'DATE_OUT_OF_ORDER'],
    [
      'a calving after its calf was weaned',
      calving(calfWith({ weaning: aWeaning({ occurredOn: '2026-11-01' }) })),
      '2026-11-02',
      'DATE_OUT_OF_ORDER',
    ],
    [
      'a calving after its calf left',
      calving(calfWith({ animal: aCalf({ exit: soldOn('2026-11-01') }) })),
      '2026-11-02',
      'DATE_OUT_OF_ORDER',
    ],
    ['a weaning before the birth', weaning, '2026-01-31', 'DATE_OUT_OF_ORDER'],
    ['a date in the future', weaning, '2026-12-27', 'DATE_IN_FUTURE'],
    [
      'an event after the cow left',
      insemination(recordsOf({ animal: anAnimal({ exit: soldOn('2026-02-01') }) })),
      '2026-02-02',
      'AFTER_EXIT',
    ],
  ])('refuses %s', (_, target, date, error) => {
    expect(correctEventDate(target, date, TODAY)).toEqual({ ok: false, error });
  });
});
