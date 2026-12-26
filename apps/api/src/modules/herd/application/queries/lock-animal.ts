import type { Animal } from '@family-herd/domain/herd';

import type { Database } from '../../../../platform/database';
import { lockAnimals } from './lock-animals';
import { readAnimals } from './read-records';

/** Locks one animal, then reads it. Null when it does not exist on this farm or was undone. */
export async function lockAnimal(
  tx: Pick<Database, 'query'>,
  farmId: string,
  animalId: string,
): Promise<Animal | null> {
  await lockAnimals(tx, farmId, [animalId]);
  const [animal = null] = await readAnimals(tx, farmId, { ids: [animalId] });
  return animal;
}
