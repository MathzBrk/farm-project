import type { Offspring } from '@family-herd/domain/herd';
import { describe, expect, it } from 'vitest';

import { aCow } from '../../test/a-cow';
import { anAnimal } from '../../test/an-animal';
import { birthsOf } from './births';

const by = { registeredBy: 'rosana', registeredAt: '2026-01-01T12:00:00.000Z' };
const aCalving = (id: string, occurredOn: string, stillbornCount = 0) => ({
  id,
  cowId: 'animal',
  inseminationId: null,
  occurredOn,
  stillbornCount,
  ...by,
});
const anInsemination = (id: string, occurredOn: string) => ({
  id,
  cowId: 'animal',
  fatherName: null,
  occurredOn,
  ...by,
});
const aCalf = (animal: Parameters<typeof anAnimal>[0]): Offspring => ({
  animal: anAnimal({ motherId: 'animal', ...animal }),
  weaning: null,
  hasBreedingEvents: false,
});

describe('birthsOf', () => {
  it('counts the births from the first, with the latest at the top', () => {
    const cow = aCow({
      calvings: [aCalving('one', '2024-01-05'), aCalving('two', '2026-01-20')],
      offspring: [
        aCalf({ id: 'twin-1', calvingId: 'two' }),
        aCalf({ id: 'twin-2', calvingId: 'two' }),
        aCalf({ id: 'oldest', calvingId: 'one' }),
      ],
      inseminations: [
        anInsemination('a', '2023-03-28'),
        anInsemination('b', '2025-03-22'),
        anInsemination('c', '2025-04-11'),
        anInsemination('d', '2026-08-14'),
      ],
    });

    const births = birthsOf(cow);

    expect(
      births.map(({ position, calves, inseminationCount }) => [
        position,
        calves.map(({ id }) => id),
        inseminationCount,
      ]),
    ).toEqual([
      [2, ['twin-1', 'twin-2'], 2],
      [1, ['oldest'], 1],
    ]);
  });

  it('includes a calf whose calving was never recorded', () => {
    const cow = aCow({ offspring: [aCalf({ id: 'calf', bornOn: '2020-05-01' })] });

    const births = birthsOf(cow);

    expect(births).toMatchObject([{ position: 1, date: '2020-05-01', calves: [{ id: 'calf' }] }]);
  });

  it('keeps a calving with no live calf', () => {
    const cow = aCow({ calvings: [aCalving('one', '2024-01-05', 2)] });

    const births = birthsOf(cow);

    expect(births).toMatchObject([{ calves: [], stillbornCount: 2 }]);
  });

  it('takes calves of the same day as twins when no calving was recorded', () => {
    const cow = aCow({
      offspring: ['one', 'two'].map((id) => aCalf({ id, bornOn: '2020-05-01' })),
      inseminations: [anInsemination('a', '2019-07-20')],
    });

    const births = birthsOf(cow);

    expect(births).toMatchObject([
      { position: 1, calves: [{ id: 'one' }, { id: 'two' }], inseminationCount: 1 },
    ]);
  });

  it('takes a calf born on the day of a calving as part of it', () => {
    const cow = aCow({
      calvings: [aCalving('one', '2020-05-01')],
      offspring: [
        aCalf({ id: 'recorded', calvingId: 'one', bornOn: '2020-05-01' }),
        aCalf({ id: 'twin', bornOn: '2020-05-01' }),
      ],
    });

    const births = birthsOf(cow);

    expect(births).toMatchObject([{ id: 'one', calves: [{ id: 'recorded' }, { id: 'twin' }] }]);
  });

  it('does not number a birth without a date', () => {
    const cow = aCow({
      offspring: [aCalf({ id: 'undated' }), aCalf({ id: 'dated', bornOn: '2020-05-01' })],
    });

    const births = birthsOf(cow);

    expect(births.map(({ id, position }) => [id, position])).toEqual([
      ['dated', 1],
      ['undated', null],
    ]);
  });
});
