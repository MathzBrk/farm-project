import { type AnimalRecords, hasBreedingEvents } from '@family-herd/domain/herd';

import type { Database } from '../../../../platform/database';
import { lockAnimals } from './lock-animals';
import {
  readAnimals,
  readCalvings,
  readInseminations,
  readNotes,
  readPhotos,
  readPregnancies,
  readPregnancyLosses,
  readWeanings,
} from './read-records';

/**
 * Locks one animal, then reads its whole history, so the domain decides on what no other
 * operation can change anymore. Null when it does not exist on this farm or was undone.
 */
export async function lockAnimalRecords(
  tx: Pick<Database, 'query'>,
  farmId: string,
  animalId: string,
): Promise<AnimalRecords | null> {
  await lockAnimals(tx, farmId, [animalId]);
  const [animal] = await readAnimals(tx, farmId, { ids: [animalId] });
  if (!animal) return null;
  const calves = await readAnimals(tx, farmId, { motherIds: [animalId] });

  const own = { animalIds: [animalId] };
  const family = { animalIds: [animalId, ...calves.map(({ id }) => id)] };
  const inseminations = await readInseminations(tx, farmId, family);
  const pregnancies = await readPregnancies(tx, farmId, family);
  const pregnancyLosses = await readPregnancyLosses(tx, farmId, family);
  const calvings = await readCalvings(tx, farmId, family);
  const weanings = await readWeanings(tx, farmId, family);

  const eventsOf = (id: string) => ({
    inseminations: inseminations.filter(({ cowId }) => cowId === id),
    pregnancies: pregnancies.filter(({ cowId }) => cowId === id),
    pregnancyLosses: pregnancyLosses.filter(({ cowId }) => cowId === id),
    calvings: calvings.filter(({ cowId }) => cowId === id),
  });
  const weaningOf = (id: string) => weanings.find(({ calfId }) => calfId === id) ?? null;

  return {
    animal,
    ...eventsOf(animalId),
    weaning: weaningOf(animalId),
    offspring: calves.map((calf) => ({
      animal: calf,
      weaning: weaningOf(calf.id),
      hasBreedingEvents: hasBreedingEvents(eventsOf(calf.id)),
    })),
    photos: await readPhotos(tx, farmId, own),
    notes: await readNotes(tx, farmId, own),
  };
}
