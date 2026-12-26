import type { PullResponse } from '@family-herd/contracts/sync';
import { type AnimalRecords, hasBreedingEvents, type Offspring } from '@family-herd/domain/herd';

/** Every record about one animal, or null when it is not in this herd. */
export function recordsOf(herd: PullResponse, animalId: string): AnimalRecords | null {
  const animal = herd.animals.find(({ id }) => id === animalId);
  if (!animal) return null;
  return {
    animal,
    ...breedingEventsOf(herd, animalId),
    weaning: weaningOf(herd, animalId),
    offspring: herd.animals
      .filter(({ motherId }) => motherId === animalId)
      .map((calf): Offspring => ({
        animal: calf,
        weaning: weaningOf(herd, calf.id),
        hasBreedingEvents: hasBreedingEvents(breedingEventsOf(herd, calf.id)),
      })),
    photos: herd.photos.filter((photo) => photo.animalId === animalId),
    notes: herd.notes.filter((note) => note.animalId === animalId),
  };
}

const breedingEventsOf = (herd: PullResponse, animalId: string) => ({
  inseminations: herd.inseminations.filter(({ cowId }) => cowId === animalId),
  pregnancies: herd.pregnancies.filter(({ cowId }) => cowId === animalId),
  pregnancyLosses: herd.pregnancyLosses.filter(({ cowId }) => cowId === animalId),
  calvings: herd.calvings.filter(({ cowId }) => cowId === animalId),
});

const weaningOf = (herd: PullResponse, animalId: string) =>
  herd.weanings.find(({ calfId }) => calfId === animalId) ?? null;
