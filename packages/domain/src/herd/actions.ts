import type { LocalDate } from '../local-date';
import { breedingState } from './breeding-state';
import type { Action, BreedingState } from './derived';
import { hasBreedingEvents } from './history';
import type { Animal, AnimalRecords, Offspring } from './records';

const BREEDING_ACTIONS: Record<BreedingState['type'], readonly Action[]> = {
  open: ['registerInsemination', 'registerExistingPregnancy'],
  inseminated: ['registerPregnancy', 'registerInsemination'],
  pregnant: ['registerCalving', 'registerPregnancyLoss'],
};

/** What the animal's profile offers right now. */
export function availableActions(records: AnimalRecords, today: LocalDate): readonly Action[] {
  const { animal, weaning } = records;
  if (animal.exit !== null) return ['undoExit'];

  const isCalf = isNursing({ animal, weaning, hasBreedingEvents: hasBreedingEvents(records) });
  const breeds = animal.sex === 'F' && !isCalf;
  const weans = isCalf || nursingCalves(records).length > 0;
  return [
    ...(breeds ? BREEDING_ACTIONS[breedingState(records, today).type] : []),
    ...(weans ? (['registerWeaning'] as const) : []),
    'registerExit',
  ];
}

/** The calves on the farm that this cow is still nursing. */
export function nursingCalves({ offspring }: AnimalRecords): Animal[] {
  return offspring.filter(isNursing).map(({ animal }) => animal);
}

/** Only a recorded birth tells that an animal is a calf: older ones have no calving. */
const isNursing = ({ animal, weaning, hasBreedingEvents: breeds }: Offspring) =>
  animal.calvingId !== null && animal.exit === null && weaning === null && !breeds;
