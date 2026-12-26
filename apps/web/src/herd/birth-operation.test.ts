import { describe, expect, it } from 'vitest';

import { aCow } from '../../test/a-cow';
import { anAnimal } from '../../test/an-animal';
import { birthOperation } from './birth-operation';

const calf = { animalId: 'calf', name: null, earTag: null, sex: 'F', breed: null } as const;

const calving = {
  id: 'known',
  cowId: 'animal',
  inseminationId: null,
  occurredOn: '2020-05-10',
  stillbornCount: 0,
  registeredBy: 'rosana',
  registeredAt: '2020-05-10T10:00:00.000Z',
};

describe('birthOperation', () => {
  it('records a calving with the calf', () => {
    const operation = birthOperation(aCow(), calf, '2020-05-10', 'new');

    expect(operation).toMatchObject({
      type: 'registerCalving',
      data: { calvingId: 'new', occurredOn: '2020-05-10', calves: [calf] },
    });
  });

  it('puts a twin in the calving of that day', () => {
    const operation = birthOperation(aCow({ calvings: [calving] }), calf, '2020-05-10', 'new');

    expect(operation).toMatchObject({
      type: 'registerAnimal',
      data: { animalId: 'calf', motherId: 'animal', calvingId: 'known', bornOn: '2020-05-10' },
    });
  });

  it('gives the twin the father of the other calf', () => {
    const twin = anAnimal({ id: 'twin', calvingId: 'known', fatherName: 'Radar' });
    const cow = aCow({
      calvings: [calving],
      offspring: [{ animal: twin, weaning: null, hasBreedingEvents: false }],
    });

    const operation = birthOperation(cow, calf, '2020-05-10', 'new');

    expect(operation.data).toMatchObject({ fatherName: 'Radar' });
  });
});
