import { pullResponseSchema } from '@family-herd/contracts/sync';
import { describe, expect, it } from 'vitest';

import { type AnimalView, animalViews } from '@/herd/animal-view';

import { demoHerd } from './demo-herd';
import { ANIMAL } from './demo-ids';
import { DEMO_PHOTOS } from './demo-photos';

const photosHere = {
  small: new Map(DEMO_PHOTOS.map(({ id, urls }) => [id, urls.small])),
  farmCoverId: null,
  isReceiving: false,
};

describe.each(['2026-12-30', '2027-03-01', '2028-02-29'])('demo herd on %s', (today) => {
  it('is what the server would send', () => {
    const herd = demoHerd(today);

    expect(pullResponseSchema.parse(herd)).toEqual(herd);
  });

  it('shows every state an animal can be in', () => {
    const views = animalViews(demoHerd(today), photosHere, today);

    expect(Object.fromEntries(views.map(({ id, stateLabel }) => [id, stateLabel]))).toEqual({
      [ANIMAL.estrela]: 'Prenhe',
      [ANIMAL.flor]: 'Prenhe',
      [ANIMAL.jandaia]: 'Prenhe',
      [ANIMAL.morena]: 'Prenhe',
      [ANIMAL.boneca]: 'Vazia',
      [ANIMAL.mimosa]: 'Inseminada',
      [ANIMAL.pintada]: 'Mamando',
      [ANIMAL.pingo]: 'Mamando',
      [ANIMAL.fumaca]: 'Garrote',
      [ANIMAL.estrela31]: 'Inseminada',
      [ANIMAL.princesa]: 'Vazia',
      [ANIMAL.cigana]: 'Vazia',
      [ANIMAL.sereno]: 'Garrote',
      [ANIMAL.lua]: 'Vazia',
      [ANIMAL.malhada]: 'Vendida',
      [ANIMAL.trovao]: 'Morreu',
    });
  });

  it('always has a cow about to calve, others soon and one later', () => {
    const views = animalViews(demoHerd(today), photosHere, today);

    expect(groupOf(views, ANIMAL.estrela)).toBe('nextDays');
    expect(groupOf(views, ANIMAL.flor)).toBe('nextWeeks');
    expect(groupOf(views, ANIMAL.jandaia)).toBe('nextWeeks');
    expect(groupOf(views, ANIMAL.morena)).toBe('later');
  });
});

function groupOf(views: readonly AnimalView[], animalId: string) {
  const breeding = views.find(({ id }) => id === animalId)?.breeding;
  return breeding?.type === 'pregnant' ? breeding.expectedCalving.group : null;
}
