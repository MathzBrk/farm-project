import type { LocalDate } from '../local-date';
import { fail, ok, type Result } from '../result';
import type { HerdErrorCode } from './errors';
import { checkBreedingEvent } from './event-rules';
import { checkOrder, hasBreedingEvents, lifeDates } from './history';
import type { AnimalChanges, NewAnimal } from './inputs';
import type { Animal, AnimalRecords, Calving, Recording } from './records';
import { registrationOf } from './registration';
import { textOrNull } from './text';

/** The records that `motherId` and `calvingId` point to, loaded by the caller. */
export type Parents = { readonly mother: Animal | null; readonly calving: Calving | null };

export function registerAnimal(
  input: NewAnimal,
  { mother, calving }: Parents,
  recording: Recording,
): Result<Animal, HerdErrorCode> {
  const animal = newAnimal(input, recording);
  const error = checkBirth(animal, mother, recording.today) ?? checkCalving(animal, calving);
  return error ? fail(error) : ok(animal);
}

/** An animal that has just joined the herd, before any check. */
export function newAnimal(input: NewAnimal, recording: Recording): Animal {
  const { animalId: id, name, earTag, sex, breed, bornOn, motherId, calvingId, fatherName } = input;
  return {
    id,
    name: textOrNull(name),
    earTag: textOrNull(earTag),
    sex,
    breed: textOrNull(breed),
    bornOn,
    motherId,
    calvingId,
    fatherName: textOrNull(fatherName),
    coverPhotoId: null,
    exit: null,
    ...registrationOf(recording),
  };
}

/** `mother` is the one the animal will have after the changes. */
export function updateAnimal(
  records: AnimalRecords,
  changes: AnimalChanges,
  { mother, today }: { readonly mother: Animal | null; readonly today: LocalDate },
): Result<Animal, HerdErrorCode> {
  const { animal } = records;
  const changed = { ...animal, ...changes };
  const updated: Animal = {
    ...changed,
    name: textOrNull(changed.name),
    earTag: textOrNull(changed.earTag),
    breed: textOrNull(changed.breed),
    fatherName: textOrNull(changed.fatherName),
  };
  const birthChanged = updated.bornOn !== animal.bornOn || updated.motherId !== animal.motherId;

  if (birthChanged && animal.calvingId !== null) return fail('BIRTH_FROM_CALVING');
  if (updated.sex !== animal.sex && (hasBreedingEvents(records) || records.offspring.length > 0)) {
    return fail('HAS_LINKED_RECORDS');
  }
  const error = birthChanged
    ? (checkBirth(updated, mother, today) ?? checkBornBeforeEvents(updated, records))
    : null;
  return error ? fail(error) : ok(updated);
}

function checkBirth(animal: Animal, mother: Animal | null, today: LocalDate): HerdErrorCode | null {
  if (animal.motherId === animal.id || mother?.motherId === animal.id) return 'OWN_MOTHER';
  if (mother?.sex === 'M') return 'NOT_FEMALE';
  if (animal.bornOn === null) return null;
  if (animal.bornOn > today) return 'DATE_IN_FUTURE';
  return mother ? checkBreedingEvent(mother, animal.bornOn, today) : null;
}

function checkCalving(animal: Animal, calving: Calving | null): HerdErrorCode | null {
  if (!calving) return null;
  if (calving.cowId !== animal.motherId) return 'DIFFERENT_COW';
  return calving.occurredOn === animal.bornOn ? null : 'DATE_OUT_OF_ORDER';
}

function checkBornBeforeEvents(animal: Animal, records: AnimalRecords): HerdErrorCode | null {
  if (animal.bornOn === null) return null;
  return checkOrder(animal.bornOn, { before: [], after: lifeDates(records) });
}
