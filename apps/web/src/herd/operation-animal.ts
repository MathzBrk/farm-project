import type { PullResponse } from '@family-herd/contracts/sync';

import { animalLabel } from './animal-labels';
import type { HerdOperation } from './operations';

type AboutAnAnimal = Exclude<HerdOperation, { type: 'renameFarm' }>;

/**
 * How the animal of an operation is called, to name it later in a notice. It is kept when the
 * person records, because a refused calving takes the calf away from the herd. The name of the farm
 * is about no animal: the notice says which name was typed.
 */
export function operationAnimalLabel(operation: HerdOperation, herd: PullResponse): string {
  if (operation.type === 'renameFarm') return operation.data.name;
  const animalId = animalIdOf(operation, herd);
  const animal = herd.animals.find(({ id }) => id === animalId);
  if (!animal) return 'Animal';
  return animalLabel(animal, herd.animals.find(({ id }) => id === animal.motherId) ?? null);
}

function animalIdOf({ data }: AboutAnAnimal, herd: PullResponse): string | undefined {
  if ('animalId' in data) return data.animalId;
  if ('cowId' in data) return data.cowId;
  if ('calfId' in data) return data.calfId;
  if ('recordId' in data) return herd.photos.find(({ id }) => id === data.recordId)?.animalId;
  return herd.inseminations.find(({ id }) => id === data.inseminationId)?.cowId;
}
