import { describe, expect, it } from 'vitest';

import { sampleHerd } from '@/mock/sample-herd';
import { ANIMAL } from '@/mock/sample-ids';

import { operationAnimalLabel } from './operation-animal';
import type { HerdOperation } from './operations';

const herd = sampleHerd('2026-12-14');
const [insemination] = herd.inseminations;
const cow = herd.animals.find(({ id }) => id === insemination?.cowId);

const CASES: [string, HerdOperation, string | null | undefined][] = [
  [
    'the animal',
    {
      type: 'registerNote',
      data: { noteId: 'note', animalId: ANIMAL.mimosa, body: 'Mancando', notedOn: '2026-12-14' },
    },
    'Mimosa',
  ],
  [
    'the calf of a weaning',
    {
      type: 'registerWeaning',
      data: { weaningId: 'weaning', calfId: ANIMAL.pintada, occurredOn: '2026-12-14' },
    },
    'Pintada',
  ],
  [
    'the cow of a calving',
    {
      type: 'registerCalving',
      data: {
        calvingId: 'calving',
        cowId: ANIMAL.estrela,
        inseminationId: null,
        occurredOn: '2026-12-14',
        stillbornCount: 0,
        fatherName: null,
        calves: [{ animalId: 'calf', name: 'Lua', earTag: null, sex: 'F', breed: null }],
      },
    },
    'Estrela',
  ],
  [
    'the cow of a corrected insemination',
    {
      type: 'correctInseminationFather',
      data: { inseminationId: insemination?.id ?? '', fatherName: 'Radar' },
    },
    cow?.name,
  ],
  [
    'the animal of a deleted photo',
    { type: 'voidRecord', data: { recordType: 'photo', recordId: herd.photos[0]?.id ?? '' } },
    'Estrela',
  ],
  ['the new name of the farm', { type: 'renameFarm', data: { name: 'Sítio Novo' } }, 'Sítio Novo'],
];

describe('operationAnimalLabel', () => {
  it.each(CASES)('names %s', (_animal, operation, name) => {
    const label = operationAnimalLabel(operation, herd);

    expect(label).toBe(name);
  });
});
