import { fail, ok, type Result } from '../result';
import type { HerdErrorCode } from './errors';
import { checkBreedingEvent, checkEventDate } from './event-rules';
import { aroundCalving, checkOrder } from './history';
import type { NewCalving, NewWeaning } from './inputs';
import type { Animal, AnimalRecords, Calving, Insemination, Recording, Weaning } from './records';
import { registrationOf } from './registration';
import { textOrNull } from './text';

/** A calving and the animals it added to the herd. They are saved together. */
export type CalvingWithCalves = { readonly calving: Calving; readonly calves: readonly Animal[] };

export function registerCalving(
  cow: AnimalRecords,
  insemination: Insemination | null,
  input: NewCalving,
  recording: Recording,
): Result<CalvingWithCalves, HerdErrorCode> {
  const { calvingId: id, occurredOn, stillbornCount } = input;
  const cowId = cow.animal.id;
  if (insemination !== null && insemination.cowId !== cowId) return fail('DIFFERENT_COW');
  const inseminationId = insemination?.id ?? null;
  const error =
    checkBreedingEvent(cow.animal, occurredOn, recording.today) ??
    checkOrder(occurredOn, aroundCalving(cow, inseminationId));
  if (error) return fail(error);

  const registration = registrationOf(recording);
  // With an insemination the father lives there, so correcting it also corrects the calves.
  const fatherName = insemination ? null : textOrNull(input.fatherName);
  const calves = input.calves.map(({ animalId, name, earTag, sex, breed }): Animal => ({
    id: animalId,
    name: textOrNull(name),
    earTag: textOrNull(earTag),
    sex,
    breed: textOrNull(breed),
    bornOn: occurredOn,
    motherId: cowId,
    calvingId: id,
    fatherName,
    coverPhotoId: null,
    exit: null,
    ...registration,
  }));
  const calving = { id, cowId, inseminationId, occurredOn, stillbornCount, ...registration };
  return ok({ calving, calves });
}

export function registerWeaning(
  calf: AnimalRecords,
  { weaningId: id, occurredOn }: NewWeaning,
  recording: Recording,
): Result<Weaning, HerdErrorCode> {
  if (calf.weaning !== null) return fail('ALREADY_RECORDED');
  const error = checkEventDate(calf.animal, occurredOn, recording.today);
  if (error) return fail(error);
  return ok({ id, calfId: calf.animal.id, occurredOn, ...registrationOf(recording) });
}
