import { pullResponseSchema } from '@family-herd/contracts/sync';
import { describe, expect, it } from 'vitest';

import { type AnimalView, animalViews } from '@/herd/animal-view';

import { sampleHerd } from './sample-herd';
import { ANIMAL } from './sample-ids';
import { SAMPLE_PHOTOS } from './sample-photos';

const photosHere = {
  small: new Map(SAMPLE_PHOTOS.map((photo) => [photo.id, photo.urls.small])),
  farmCoverId: null,
  isReceiving: false,
};

describe.each(['2026-12-14', '2027-03-01', '2028-02-29'])('sample herd on %s', (today) => {
  it('is what the server would send', () => {
    const herd = sampleHerd(today);

    expect(pullResponseSchema.parse(herd)).toEqual(herd);
  });

  it('has an animal in each state', () => {
    const views = animalViews(sampleHerd(today), photosHere, today);

    const states = new Map(views.map(({ id, stateLabel }) => [id, stateLabel]));
    expect(Object.fromEntries(states)).toMatchObject({
      [ANIMAL.boneca]: 'Vazia',
      [ANIMAL.estrela31]: 'Inseminada',
      [ANIMAL.estrela]: 'Prenhe',
      [ANIMAL.mimosa]: 'Prenhe',
      [ANIMAL.pintada]: 'Mamando',
      [ANIMAL.fumaca]: 'Garrote',
      [ANIMAL.malhada]: 'Vendida',
    });
  });

  it('has cows due in the next days, in the next weeks and later', () => {
    const views = animalViews(sampleHerd(today), photosHere, today);

    const groups = views.flatMap(({ breeding }) =>
      breeding.type === 'pregnant' ? breeding.expectedCalving.group : [],
    );
    expect(groups.toSorted()).toEqual([
      'later',
      ...['nextDays', 'nextDays', 'nextDays', 'nextDays'],
      ...['nextWeeks', 'nextWeeks'],
    ]);
  });
});

describe('animalViews', () => {
  it('covers an animal with its latest photo, and leaves one without photos uncovered', () => {
    const views = animalViews(sampleHerd('2026-12-14'), photosHere, '2026-12-14');

    expect(find(views, ANIMAL.estrela)?.cover?.small).toContain('estrela');
    expect(find(views, ANIMAL.morena)?.cover).toBeNull();
  });

  it('tells the father from the insemination, or from the animal when there is none', () => {
    const views = animalViews(sampleHerd('2026-12-14'), photosHere, '2026-12-14');

    expect(find(views, ANIMAL.pintada)?.father).toBe('Jaguar');
    expect(find(views, ANIMAL.estrela)?.father).toBe('Radar');
    expect(find(views, ANIMAL.mimosa)?.father).toBeNull();
  });
});

const find = (views: readonly AnimalView[], id: string) => views.find((view) => view.id === id);
