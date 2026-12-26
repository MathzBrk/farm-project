import type { Animal, BreedingState, LocalDate, Sex } from '@family-herd/domain/herd';

import { ageOf } from './dates';
import { exitLabel } from './exit-labels';

const sexLabel = (sex: Sex): string => (sex === 'F' ? 'Fêmea' : 'Macho');

/** "nº 031" or "sem brinco" */
export const tagLabel = ({ earTag }: Animal): string =>
  earTag === null ? 'sem brinco' : `nº ${earTag}`;

/** "nº 031 · Gir", without the breed when it is not known. */
export const breedAndTag = (animal: Animal): string =>
  [tagLabel(animal), animal.breed].filter((part) => part !== null).join(' · ');

/** "Sêmen Jaguar": the family knows a father by the name on the semen. */
export const semenLabel = (fatherName: string | null): string =>
  fatherName === null ? 'Sêmen não anotado' : `Sêmen ${fatherName}`;

/** "1 animal" or "3 animais" */
export const animalCount = (count: number): string =>
  count === 1 ? '1 animal' : `${String(count)} animais`;

/** Alphabetical order for `toSorted`. */
export const byLabel = (one: { label: string }, other: { label: string }): number =>
  one.label.localeCompare(other.label, 'pt-BR', { numeric: true });

/** Its name; without one, its tag, its mother or its sex, so there is always something to read. */
export function animalLabel(animal: Animal, mother: Animal | null): string {
  if (animal.name !== null) return animal.name;
  if (animal.earTag !== null) return tagLabel(animal);
  const parent = mother && (mother.name !== null || mother.earTag !== null) ? mother : null;
  if (!parent) return `${sexLabel(animal.sex)} sem nome`;
  return `${animal.sex === 'F' ? 'Filha' : 'Filho'} da ${animalLabel(parent, null)}`;
}

/** The label inside a sentence: "a Mimosa", "o nº 040", "a filha da Mimosa". */
export function animalMention(animal: Animal, mother: Animal | null): string {
  const label = animalLabel(animal, mother);
  const inSentence =
    animal.name === null ? `${label.charAt(0).toLowerCase()}${label.slice(1)}` : label;
  return `${animal.sex === 'F' ? 'a' : 'o'} ${inSentence}`;
}

/** "Fêmea · Girolando · 2 anos", without what is not known. */
export function animalDescription({ sex, breed, bornOn }: Animal, today: LocalDate): string {
  const age = bornOn === null ? null : ageOf(bornOn, today);
  return [sexLabel(sex), breed, age].filter((part) => part !== null).join(' · ');
}

const BREEDING_LABELS: Record<BreedingState['type'], string> = {
  open: 'Vazia',
  inseminated: 'Inseminada',
  pregnant: 'Prenhe',
};

interface StateFacts {
  readonly animal: Animal;
  readonly isNursing: boolean;
  readonly breeding: BreedingState;
}

export function stateLabel({ animal, isNursing, breeding }: StateFacts): string {
  if (animal.exit) return exitLabel(animal.exit, animal.sex);
  if (isNursing) return 'Mamando';
  return animal.sex === 'F' ? BREEDING_LABELS[breeding.type] : 'Garrote';
}
