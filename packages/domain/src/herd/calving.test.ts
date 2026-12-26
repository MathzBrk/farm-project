import { describe, expect, it } from 'vitest';

import { registerCalving, registerWeaning } from './calving';
import type { HerdErrorCode } from './errors';
import type { NewCalf, NewCalving } from './inputs';
import type { AnimalRecords, Insemination } from './records';
import {
  aCalf,
  anAnimal,
  anInsemination,
  aPregnancy,
  aRecording,
  aWeaning,
  recordsOf,
} from './records.fixture';

const by = { registeredBy: 'joao', registeredAt: '2026-12-26T09:00:00.000Z' };

describe('registerCalving', () => {
  const calf: NewCalf = { animalId: 'pintada', name: ' ', earTag: ' 12 ', sex: 'F', breed: null };
  const register = (
    input: Partial<NewCalving> = {},
    insemination: Insemination | null = anInsemination(),
    records: Partial<AnimalRecords> = {},
  ) =>
    registerCalving(
      recordsOf({ inseminations: [anInsemination()], ...records }),
      insemination,
      {
        calvingId: 'new',
        cowId: 'mimosa',
        inseminationId: insemination?.id ?? null,
        occurredOn: '2026-10-20',
        stillbornCount: 0,
        fatherName: ' Trovão ',
        calves: [calf],
        ...input,
      },
      aRecording,
    );

  it('returns the calving and its calf, even when the pregnancy was never confirmed', () => {
    expect(register()).toEqual({
      ok: true,
      value: {
        calving: {
          id: 'new',
          cowId: 'mimosa',
          inseminationId: 'insemination',
          occurredOn: '2026-10-20',
          stillbornCount: 0,
          ...by,
        },
        calves: [
          {
            id: 'pintada',
            name: null,
            earTag: '12',
            sex: 'F',
            breed: null,
            bornOn: '2026-10-20',
            motherId: 'mimosa',
            calvingId: 'new',
            fatherName: null,
            coverPhotoId: null,
            exit: null,
            ...by,
          },
        ],
      },
    });
  });

  it('writes the father on the calves when there is no insemination', () => {
    expect(register({}, null)).toMatchObject({
      ok: true,
      value: { calving: { inseminationId: null }, calves: [{ fatherName: 'Trovão' }] },
    });
  });

  it.each<[string, Partial<NewCalving>, number, number]>([
    ['twins', { calves: [calf, { ...calf, animalId: 'malhada' }] }, 2, 0],
    ['only a stillborn calf', { calves: [], stillbornCount: 1 }, 0, 1],
    ['an old calving without a known calf', { calves: [] }, 0, 0],
  ])('accepts %s', (_, input, calves, stillbornCount) => {
    const result = register(input);

    expect(result).toMatchObject({ ok: true, value: { calving: { stillbornCount } } });
    expect(result.ok && result.value.calves).toHaveLength(calves);
  });

  it.each<[string, HerdErrorCode, ReturnType<typeof register>]>([
    ['a male', 'NOT_FEMALE', register({}, null, { animal: anAnimal({ sex: 'M' }) })],
    [
      'an insemination of another cow',
      'DIFFERENT_COW',
      register({}, anInsemination({ cowId: 'estrela' })),
    ],
    ['a date before the insemination', 'DATE_OUT_OF_ORDER', register({ occurredOn: '2026-01-09' })],
    [
      'a date before the pregnancy',
      'DATE_OUT_OF_ORDER',
      register({ occurredOn: '2026-03-09' }, anInsemination(), { pregnancies: [aPregnancy()] }),
    ],
  ])('refuses %s', (_, error, result) => {
    expect(result).toEqual({ ok: false, error });
  });
});

describe('registerWeaning', () => {
  const wean = (records: Partial<AnimalRecords>, occurredOn = '2026-12-20') =>
    registerWeaning(
      recordsOf({ animal: aCalf(), ...records }),
      { weaningId: 'new', calfId: 'calf', occurredOn },
      aRecording,
    );

  it('accepts the old weaning of an animal that no longer counts as nursing', () => {
    const animal = aCalf({ bornOn: '2021-03-01' });

    const result = registerWeaning(
      recordsOf({ animal }),
      { weaningId: 'new', calfId: 'calf', occurredOn: '2021-10-15' },
      aRecording,
    );

    expect(result).toMatchObject({
      ok: true,
      value: { calfId: 'calf', occurredOn: '2021-10-15' },
    });
  });

  it('returns the weaning, of a male too', () => {
    const value = { id: 'new', calfId: 'calf', occurredOn: '2026-12-20', ...by };

    expect(wean({})).toEqual({ ok: true, value });
    expect(wean({ animal: aCalf({ sex: 'M' }) })).toEqual({ ok: true, value });
  });

  it('refuses a second weaning, and one before the birth', () => {
    expect(wean({ weaning: aWeaning() })).toEqual({ ok: false, error: 'ALREADY_RECORDED' });
    expect(wean({}, '2026-10-19')).toEqual({ ok: false, error: 'DATE_OUT_OF_ORDER' });
  });
});
