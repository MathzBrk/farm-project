import type { AnimalPhoto } from '@family-herd/domain/herd';
import { describe, expect, it } from 'vitest';

import { sampleHerd } from '@/mock/sample-herd';
import { ANIMAL, MEMBER } from '@/mock/sample-ids';

import { animalViews } from './animal-view';

const TODAY = '2026-12-14';
const herd = sampleHerd(TODAY);

const aPhoto = (id: string, takenOn: string, isUploaded = true): AnimalPhoto => ({
  id,
  animalId: ANIMAL.morena,
  takenOn,
  uploadedAt: isUploaded ? '2026-12-14T12:00:00.000Z' : null,
  registeredBy: MEMBER.junior,
  registeredAt: '2026-12-14T12:00:00.000Z',
});

/** The farm with these photos of Morena. */
const farmWith = (photos: readonly AnimalPhoto[], coverPhotoId: string | null = null) => ({
  ...herd,
  photos: [...photos],
  animals: herd.animals
    .filter(({ id }) => id === ANIMAL.morena)
    .map((animal) => ({ ...animal, coverPhotoId })),
});

const photosHere = (ids: readonly string[], isReceiving = false) => ({
  small: new Map(ids.map((id) => [id, `blob:${id}`])),
  farmCoverId: null,
  isReceiving,
});

const older = aPhoto('older', '2026-01-01');
const newer = aPhoto('newer', '2026-06-01');

describe('animalViews, with photos', () => {
  it('covers the animal with the latest photo', () => {
    const [morena] = animalViews(farmWith([older, newer]), photosHere(['older', 'newer']), TODAY);

    expect(morena?.cover).toEqual({ photoId: 'newer', small: 'blob:newer' });
  });

  it('keeps the older photo as the cover until the latest arrives', () => {
    const [morena] = animalViews(farmWith([older, newer]), photosHere(['older']), TODAY);

    expect(morena?.cover).toEqual({ photoId: 'older', small: 'blob:older' });
  });

  it('covers the animal with the chosen photo', () => {
    const farm = farmWith([older, newer], 'older');

    const [morena] = animalViews(farm, photosHere(['older', 'newer']), TODAY);

    expect(morena?.cover?.photoId).toBe('older');
  });

  it('shows another photo until the chosen one arrives', () => {
    const farm = farmWith([older, newer], 'newer');

    const [morena] = animalViews(farm, photosHere(['older']), TODAY);

    expect(morena?.cover?.photoId).toBe('older');
  });

  it('has no cover while no photo is here', () => {
    const [morena] = animalViews(farmWith([older, newer]), photosHere([]), TODAY);

    expect(morena?.cover).toBeNull();
  });

  it('gives every photo, the latest first, with those that are missing', () => {
    const [morena] = animalViews(farmWith([older, newer]), photosHere(['older']), TODAY);

    expect(morena?.photos).toEqual([
      { photo: newer, small: null, missing: 'needs-internet' },
      { photo: older, small: 'blob:older', missing: null },
    ]);
  });

  it.each([
    ['receiving', true, true],
    ['needs-internet', true, false],
    ['not-sent', false, true],
  ])('says why a photo is missing: %s', (missing, isUploaded, isReceiving) => {
    const farm = farmWith([aPhoto('photo', '2026-06-01', isUploaded)]);

    const [morena] = animalViews(farm, photosHere([], isReceiving), TODAY);

    expect(morena?.photos[0]?.missing).toBe(missing);
  });
});
