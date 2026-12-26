import { byLabel } from './animal-labels';
import type { AnimalView } from './animal-view';

/** The females that may be a mother: all but the calves still nursing. */
const grownFemales = (animals: readonly AnimalView[]): AnimalView[] =>
  animals
    .filter(({ records, isNursing }) => records.animal.sex === 'F' && !isNursing)
    .toSorted(byLabel);

const isOnFarm = ({ records }: AnimalView) => records.animal.exit === null;

/** For a calving that is happening now. */
export const possibleMothers = (animals: readonly AnimalView[]): AnimalView[] =>
  grownFemales(animals).filter(isOnFarm);

/** For an animal of any age: its mother may have left since. The ones that left come last. */
export const mothersEver = (animals: readonly AnimalView[]): AnimalView[] => [
  ...possibleMothers(animals),
  ...grownFemales(animals).filter((animal) => !isOnFarm(animal)),
];
