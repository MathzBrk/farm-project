import type { LocalDate, Sex } from '@family-herd/domain/herd';

import type { ChosenPhoto } from '@/components/PhotoField';
import type { AnimalView } from '@/herd/animal-view';
import { birthOperation } from '@/herd/birth-operation';
import type { HerdOperation } from '@/herd/operations';

/** The answers so far. Null is a question without an answer. */
export interface NewAnimalAnswers {
  readonly photo: ChosenPhoto | null;
  readonly name: string;
  readonly earTag: string;
  readonly sex: Sex | null;
  readonly breed: string;
  readonly origin: 'bornHere' | 'alreadyHere' | null;
  /** The id of the mother, or "Não sei". */
  readonly mother: string | null;
  readonly bornOn: LocalDate | null;
}

export const NO_ANSWERS: NewAnimalAnswers = {
  photo: null,
  name: '',
  earTag: '',
  sex: null,
  breed: '',
  origin: null,
  mother: null,
  bornOn: null,
};

export const UNKNOWN_MOTHER = 'unknown';

export type NewAnimalStep = 'photo' | 'name' | 'sexAndBreed' | 'origin';

const STEPS: readonly NewAnimalStep[] = ['photo', 'name', 'sexAndBreed', 'origin'];

/** The photo is a step of its own: without photos there is nothing to ask in it. */
export const stepsOf = (takesPhotos: boolean) =>
  STEPS.filter((step) => takesPhotos || step !== 'photo');

interface Facts {
  readonly step: NewAnimalStep;
  readonly tagOwner: AnimalView | null;
  readonly animals: readonly AnimalView[];
  readonly animalId: string;
  readonly calvingId: string;
}

/** What to record or, until the last step, what is missing in the ones already seen. */
export function newAnimalOperations(
  answers: NewAnimalAnswers,
  facts: Facts,
): readonly HerdOperation[] | string {
  const { step, tagOwner, animalId } = facts;
  const { name, earTag, sex, breed, origin } = answers;
  if (step === 'photo') return [];
  if (tagOwner) return 'Troque o número';
  if (step === 'name') return [];
  if (sex === null) return 'Escolha fêmea ou macho';
  if (step === 'sexAndBreed') return [];
  if (origin === null) return 'Escolha como chegou';

  const animal = { animalId, name, earTag, sex, breed };
  return origin === 'alreadyHere'
    ? [{ type: 'registerAnimal', data: { ...animal, ...UNKNOWN_BIRTH } }]
    : bornHere(animal, answers, facts);
}

const UNKNOWN_BIRTH = { bornOn: null, motherId: null, calvingId: null, fatherName: null };

/** With a known mother it is a calving of hers; without one, only the date is known. */
function bornHere(
  animal: Parameters<typeof birthOperation>[1],
  { mother, bornOn }: NewAnimalAnswers,
  { animals, calvingId }: Facts,
): readonly HerdOperation[] | string {
  if (mother === null) return 'Escolha a mãe';
  if (bornOn === null) return 'Escolha o dia';
  const motherView = animals.find(({ id }) => id === mother);
  return motherView
    ? [birthOperation(motherView.records, animal, bornOn, calvingId)]
    : [{ type: 'registerAnimal', data: { ...animal, ...UNKNOWN_BIRTH, bornOn } }];
}
