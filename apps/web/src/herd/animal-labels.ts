import type { Animal, BreedingState, LocalDate, Sex } from '@family-herd/domain/herd';

import { ageOf } from './dates';

const sexLabel = (sex: Sex): string => (sex === 'F' ? 'Fêmea' : 'Macho');

/** "nº 031" or "sem brinco" */
export const tagLabel = ({ earTag }: Animal): string =>
  earTag === null ? 'sem brinco' : `nº ${earTag}`;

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
  if (animal.exit?.reason === 'died') return 'Morreu';
  if (animal.exit) return animal.sex === 'F' ? 'Vendida' : 'Vendido';
  if (isNursing) return 'Mamando';
  return animal.sex === 'F' ? BREEDING_LABELS[breeding.type] : 'Garrote';
}
