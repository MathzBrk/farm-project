import { pullResponseSchema } from '@family-herd/contracts/sync';
import { describe, expect, it } from 'vitest';

import { type AnimalView, animalViews } from '@/herd/animal-view';

import { sampleHerd } from './sample-herd';
import { ANIMAL } from './sample-ids';
import { SAMPLE_PHOTOS } from './sample-photos';

const urls = new Map(SAMPLE_PHOTOS.map((photo) => [photo.id, photo.urls]));

describe.each(['2026-12-14', '2027-03-01', '2028-02-29'])('sample herd on %s', (today) => {
  const views = animalViews(sampleHerd(today), urls, today);
  const view = (id: string): AnimalView | undefined => views.find((animal) => animal.id === id);

  it('is what the server would send', () => {
    const herd = sampleHerd(today);

    expect(pullResponseSchema.parse(herd)).toEqual(herd);
  });

  it.each([
    [ANIMAL.boneca, 'Vazia'],
    [ANIMAL.estrela31, 'Inseminada'],
    [ANIMAL.estrela, 'Prenhe'],
    [ANIMAL.mimosa, 'Prenhe'],
    [ANIMAL.pintada, 'Mamando'],
    [ANIMAL.fumaca, 'Garrote'],
    [ANIMAL.malhada, 'Vendida'],
  ])('has the animal %s as %s', (id, state) => {
    expect(view(id)?.stateLabel).toBe(state);
  });

  it('has cows due in the next days, in the next weeks and later', () => {
    const groups = views.flatMap(({ breeding }) =>
      breeding.type === 'pregnant' ? breeding.expectedCalving.group : [],
    );

    expect(groups.toSorted()).toEqual([
      ...Array.from({ length: 1 }, () => 'later'),
      ...Array.from({ length: 4 }, () => 'nextDays'),
      ...Array.from({ length: 2 }, () => 'nextWeeks'),
    ]);
  });

  it('has an animal without a photo, and the latest photo as the cover of the others', () => {
    expect(view(ANIMAL.morena)?.cover).toBeNull();
    expect(view(ANIMAL.estrela)?.cover?.full).toContain('estrela');
  });

  it('tells the father from the insemination, or from the animal when there is none', () => {
    expect(view(ANIMAL.pintada)?.father).toBe('Jaguar');
    expect(view(ANIMAL.estrela)?.father).toBe('Radar');
    expect(view(ANIMAL.mimosa)?.father).toBeNull();
  });
});
