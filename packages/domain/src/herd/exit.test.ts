import { describe, expect, it } from 'vitest';

import type { HerdErrorCode } from './errors';
import { registerExit, undoExit } from './exit';
import type { NewExit } from './inputs';
import type { AnimalRecords } from './records';
import {
  aCalving,
  aLoss,
  anAnimal,
  anInsemination,
  anOffspring,
  aPregnancy,
  aRecording,
  aWeaning,
  recordsOf,
  soldOn,
} from './records.fixture';

const sale: NewExit = {
  animalId: 'mimosa',
  leftOn: '2026-11-01',
  reason: 'sold',
  salePriceInCents: 250_000,
  buyer: ' Seu Zé ',
};
const by = { registeredBy: 'joao', registeredAt: '2026-12-26T09:00:00.000Z' };

describe('registerExit', () => {
  it('records a sale', () => {
    expect(registerExit(recordsOf(), sale, aRecording)).toEqual({
      ok: true,
      value: anAnimal({
        exit: {
          reason: 'sold',
          leftOn: '2026-11-01',
          salePriceInCents: 250_000,
          buyer: 'Seu Zé',
          ...by,
        },
      }),
    });
  });

  it('records a death', () => {
    const death: NewExit = {
      animalId: 'mimosa',
      leftOn: '2026-11-01',
      reason: 'died',
      deathCause: ' ',
    };

    expect(registerExit(recordsOf(), death, aRecording)).toEqual({
      ok: true,
      value: anAnimal({
        exit: { reason: 'died', leftOn: '2026-11-01', deathCause: null, ...by },
      }),
    });
  });

  it('accepts an exit on the day of the last event', () => {
    const records = recordsOf({ inseminations: [anInsemination({ occurredOn: '2026-11-01' })] });

    expect(registerExit(records, sale, aRecording).ok).toBe(true);
  });

  const late = { occurredOn: '2026-11-02' };

  it.each<[string, HerdErrorCode, Partial<AnimalRecords>]>([
    ['a second exit', 'ALREADY_RECORDED', { animal: anAnimal({ exit: soldOn('2026-06-01') }) }],
    ['one before the birth', 'DATE_OUT_OF_ORDER', { animal: anAnimal({ bornOn: '2026-11-02' }) }],
    ['one before an insemination', 'DATE_OUT_OF_ORDER', { inseminations: [anInsemination(late)] }],
    [
      'one before a pregnancy',
      'DATE_OUT_OF_ORDER',
      { pregnancies: [aPregnancy({ confirmedOn: '2026-11-02' })] },
    ],
    ['one before a loss', 'DATE_OUT_OF_ORDER', { pregnancyLosses: [aLoss(late)] }],
    ['one before a calving', 'DATE_OUT_OF_ORDER', { calvings: [aCalving(late)] }],
    [
      'one before the birth of a calf',
      'DATE_OUT_OF_ORDER',
      { offspring: [anOffspring({ animal: anAnimal({ id: 'pintada', bornOn: '2026-11-02' }) })] },
    ],
    ['one before its weaning', 'DATE_OUT_OF_ORDER', { weaning: aWeaning(late) }],
  ])('refuses %s', (_, error, records) => {
    expect(registerExit(recordsOf(records), sale, aRecording)).toEqual({ ok: false, error });
  });
});

it('brings the animal back when the exit is undone', () => {
  expect(undoExit(anAnimal({ exit: soldOn('2026-06-01') }))).toEqual(anAnimal());
});
