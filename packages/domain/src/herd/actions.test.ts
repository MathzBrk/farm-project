import { describe, expect, it } from 'vitest';

import { availableActions, nursingCalves } from './actions';
import type { Action } from './derived';
import type { AnimalRecords } from './records';
import {
  aCalf,
  aCalving,
  anAnimal,
  anInsemination,
  anOffspring,
  aPregnancy,
  aWeaning,
  recordsOf,
  soldOn,
  TODAY,
} from './records.fixture';

const inseminations = [anInsemination()];
const open: Action[] = ['registerInsemination', 'registerExistingPregnancy'];

describe('availableActions', () => {
  it.each<[string, Partial<AnimalRecords>, Action[]]>([
    ['an open cow', {}, [...open, 'registerExit']],
    [
      'an inseminated cow',
      { inseminations },
      ['registerPregnancy', 'registerInsemination', 'registerExit'],
    ],
    [
      'a pregnant cow',
      { inseminations, pregnancies: [aPregnancy()] },
      ['registerCalving', 'registerPregnancyLoss', 'registerExit'],
    ],
    [
      'an open cow with a nursing calf',
      { calvings: [aCalving()], offspring: [anOffspring()] },
      [...open, 'registerWeaning', 'registerExit'],
    ],
    ['a male', { animal: anAnimal({ sex: 'M' }) }, ['registerExit']],
    ['an animal that left', { animal: anAnimal({ exit: soldOn('2026-06-01') }) }, ['undoExit']],
    ['a female calf', { animal: aCalf() }, ['registerWeaning', 'registerExit']],
    ['a male calf', { animal: aCalf({ sex: 'M' }) }, ['registerWeaning', 'registerExit']],
    ['a weaned heifer', { animal: aCalf(), weaning: aWeaning() }, [...open, 'registerExit']],
    [
      'a female calf 364 days old',
      { animal: aCalf({ bornOn: '2025-12-27' }) },
      ['registerWeaning', 'registerExit'],
    ],
    [
      'a female never marked as weaned, 365 days old',
      { animal: aCalf({ bornOn: '2025-12-26' }) },
      [...open, 'registerExit'],
    ],
    [
      'a male never marked as weaned, 365 days old',
      { animal: aCalf({ sex: 'M', bornOn: '2025-12-26' }) },
      ['registerExit'],
    ],
    [
      'a female with breeding events that was never marked as weaned',
      { animal: aCalf(), inseminations },
      ['registerPregnancy', 'registerInsemination', 'registerExit'],
    ],
  ])('for %s', (_, records, actions) => {
    expect(availableActions(recordsOf(records), TODAY)).toEqual(actions);
  });
});

it('lists only the calves still nursing', () => {
  const offspring = [
    anOffspring(),
    anOffspring({ animal: aCalf({ id: 'weaned' }), weaning: aWeaning() }),
    anOffspring({ animal: aCalf({ id: 'sold', exit: soldOn('2026-11-01') }) }),
    anOffspring({ animal: aCalf({ id: 'grown' }), hasBreedingEvents: true }),
    anOffspring({ animal: aCalf({ id: 'birthNotRecorded', calvingId: null }) }),
    anOffspring({ animal: aCalf({ id: 'birthDateUnknown', bornOn: null }) }),
    anOffspring({ animal: aCalf({ id: 'yearOld', bornOn: '2025-12-26' }) }),
  ];

  expect(nursingCalves(recordsOf({ offspring }), TODAY).map(({ id }) => id)).toEqual(['calf']);
});
