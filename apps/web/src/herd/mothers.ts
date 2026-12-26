import { byLabel } from './animal-labels';
import type { AnimalView } from './animal-view';

/** The females on the farm that may be a mother: all but the calves still nursing. */
export const possibleMothers = (animals: readonly AnimalView[]): AnimalView[] =>
  animals
    .filter(
      ({ records: { animal }, isNursing }) =>
        animal.sex === 'F' && animal.exit === null && !isNursing,
    )
    .toSorted(byLabel);
