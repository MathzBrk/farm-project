import type { AnimalRecords, LocalDate, Sex } from '@family-herd/domain/herd';

import { inseminationOfCalving } from './calving-insemination';
import type { HerdOperation } from './operations';

interface Calf {
  readonly animalId: string;
  readonly name: string | null;
  readonly earTag: string | null;
  readonly sex: Sex;
  readonly breed: string | null;
}

/** The calving the cow already has on this day, so a twin joins it instead of making another. */
export const calvingOn = ({ calvings }: AnimalRecords, day: LocalDate) =>
  calvings.find(({ occurredOn }) => occurredOn === day) ?? null;

/** Records the calf in the history of its mother. */
export function birthOperation(
  mother: AnimalRecords,
  calf: Calf,
  day: LocalDate,
  newCalvingId: string,
): HerdOperation {
  const motherId = mother.animal.id;
  const calving = calvingOn(mother, day);
  if (calving) {
    // Without an insemination, each calf of the calving has the father written down.
    const twin = mother.offspring.find(({ animal }) => animal.calvingId === calving.id);
    const fatherName = calving.inseminationId === null ? (twin?.animal.fatherName ?? null) : null;
    const birth = { bornOn: day, motherId, calvingId: calving.id, fatherName };
    return { type: 'registerAnimal', data: { ...calf, ...birth } };
  }
  return calvingWith(mother, { calves: [calf], stillbornCount: 0 }, day, newCalvingId);
}

/** A calving nobody recorded at the time. Without calves, nobody knows more about it. */
export const calvingWith = (
  mother: AnimalRecords,
  { calves, stillbornCount }: { calves: readonly Calf[]; stillbornCount: number },
  day: LocalDate,
  calvingId: string,
): HerdOperation => ({
  type: 'registerCalving',
  data: {
    calvingId,
    cowId: mother.animal.id,
    inseminationId: inseminationOfCalving(mother, day)?.id ?? null,
    occurredOn: day,
    stillbornCount,
    fatherName: null,
    calves: [...calves],
  },
});
