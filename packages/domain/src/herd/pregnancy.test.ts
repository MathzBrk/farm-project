import { describe, expect, it } from 'vitest';

import type { HerdErrorCode } from './errors';
import {
  correctInseminationFather,
  registerInsemination,
  registerPregnancy,
  registerPregnancyLoss,
} from './pregnancy';
import type { AnimalRecords } from './records';
import {
  aCalving,
  aLoss,
  anAnimal,
  anInsemination,
  aPregnancy,
  aRecording,
  recordsOf,
} from './records.fixture';

const by = { registeredBy: 'joao', registeredAt: '2026-12-26T09:00:00.000Z' };
const male = { animal: anAnimal({ sex: 'M' }) };

describe('registerInsemination', () => {
  const input = {
    inseminationId: 'new',
    cowId: 'mimosa',
    fatherName: ' Trovão ',
    occurredOn: '2026-12-01',
  };

  it.each<[string, Partial<AnimalRecords>]>([
    ['a cow without records', {}],
    ['a cow already inseminated that day', { inseminations: [anInsemination(input)] }],
    ['a pregnant cow', { inseminations: [anInsemination()], pregnancies: [aPregnancy()] }],
  ])('accepts %s', (_, records) => {
    expect(registerInsemination(recordsOf(records), input, aRecording)).toEqual({
      ok: true,
      value: {
        id: 'new',
        cowId: 'mimosa',
        fatherName: 'Trovão',
        occurredOn: '2026-12-01',
        ...by,
      },
    });
  });

  it('refuses a male', () => {
    expect(registerInsemination(recordsOf(male), input, aRecording)).toEqual({
      ok: false,
      error: 'NOT_FEMALE',
    });
  });
});

describe('registerPregnancy', () => {
  const inseminated = { inseminations: [anInsemination()] };
  const register = (
    records: Partial<AnimalRecords>,
    confirmedOn = '2026-03-10',
    insemination = anInsemination(),
  ) =>
    registerPregnancy(
      recordsOf({ ...inseminated, ...records }),
      insemination,
      { pregnancyId: 'new', cowId: 'mimosa', inseminationId: insemination.id, confirmedOn },
      aRecording,
    );

  it('returns the pregnancy', () => {
    expect(register({})).toEqual({
      ok: true,
      value: {
        id: 'new',
        cowId: 'mimosa',
        inseminationId: 'insemination',
        confirmedOn: '2026-03-10',
        ...by,
      },
    });
  });

  it('accepts the day of the insemination, and a second record of the same pregnancy', () => {
    expect(register({}, '2026-01-10').ok).toBe(true);
    expect(register({ pregnancies: [aPregnancy()] }).ok).toBe(true);
  });

  it('refuses a male, and an insemination of another cow', () => {
    expect(register(male)).toEqual({ ok: false, error: 'NOT_FEMALE' });
    expect(register({}, '2026-03-10', anInsemination({ cowId: 'estrela' }))).toEqual({
      ok: false,
      error: 'DIFFERENT_COW',
    });
  });

  it.each<[string, Partial<AnimalRecords>, string]>([
    ['before the insemination', {}, '2026-01-09'],
    ['after the calving it led to', { calvings: [aCalving()] }, '2026-10-21'],
  ])('refuses a date %s', (_, records, confirmedOn) => {
    expect(register(records, confirmedOn)).toEqual({ ok: false, error: 'DATE_OUT_OF_ORDER' });
  });

  it('does not look at the calving of another insemination', () => {
    const calvings = [aCalving({ inseminationId: 'older', occurredOn: '2026-02-01' })];

    expect(register({ calvings }).ok).toBe(true);
  });
});

describe('registerPregnancyLoss', () => {
  const pregnant = { inseminations: [anInsemination()], pregnancies: [aPregnancy()] };
  const register = (
    records: Partial<AnimalRecords>,
    occurredOn = '2026-05-10',
    pregnancy = aPregnancy(),
  ) =>
    registerPregnancyLoss(
      recordsOf({ ...pregnant, ...records }),
      pregnancy,
      { pregnancyLossId: 'new', cowId: 'mimosa', pregnancyId: pregnancy.id, occurredOn },
      aRecording,
    );

  it('returns the loss', () => {
    expect(register({})).toEqual({
      ok: true,
      value: {
        id: 'new',
        cowId: 'mimosa',
        pregnancyId: 'pregnancy',
        occurredOn: '2026-05-10',
        ...by,
      },
    });
  });

  it.each<[string, HerdErrorCode, ReturnType<typeof register>]>([
    ['a male', 'NOT_FEMALE', register(male)],
    [
      'a pregnancy of another cow',
      'DIFFERENT_COW',
      register({}, '2026-05-10', aPregnancy({ cowId: 'estrela' })),
    ],
    ['a second loss', 'ALREADY_RECORDED', register({ pregnancyLosses: [aLoss()] })],
    ['a date before the pregnancy', 'DATE_OUT_OF_ORDER', register({}, '2026-03-09')],
  ])('refuses %s', (_, error, result) => {
    expect(result).toEqual({ ok: false, error });
  });

  it.each(['2026-05-10', '2026-10-20', '2026-12-01'])(
    'refuses a loss on %s when the pregnancy ended in a calving on 2026-10-20',
    (occurredOn) => {
      const result = register({ calvings: [aCalving()] }, occurredOn);

      expect(result).toEqual({ ok: false, error: 'ALREADY_RECORDED' });
    },
  );

  it.each([null, 'older'])('does not look at a calving of insemination %s', (inseminationId) => {
    const result = register({ calvings: [aCalving({ inseminationId })] });

    expect(result.ok).toBe(true);
  });

  it('accepts the loss of another pregnancy of the cow', () => {
    expect(register({ pregnancyLosses: [aLoss({ pregnancyId: 'older' })] }).ok).toBe(true);
  });
});

it("corrects and clears the father's name", () => {
  const insemination = anInsemination({ fatherName: 'Trovao' });

  expect(correctInseminationFather(insemination, ' Trovão ').fatherName).toBe('Trovão');
  expect(correctInseminationFather(insemination, null).fatherName).toBeNull();
});
