import { fail, ok, type Result } from '../result';
import type { HerdErrorCode } from './errors';
import { checkBreedingEvent } from './event-rules';
import { aroundLoss, aroundPregnancy, checkOrder } from './history';
import type { NewInsemination, NewPregnancy, NewPregnancyLoss } from './inputs';
import type { AnimalRecords, Insemination, Pregnancy, PregnancyLoss, Recording } from './records';
import { registrationOf } from './registration';
import { textOrNull } from './text';

// None of these looks at the cow's current state: old notebook entries arrive late, and two
// phones may record the same event. Only what cannot be true is refused.

export function registerInsemination(
  cow: AnimalRecords,
  input: NewInsemination,
  recording: Recording,
): Result<Insemination, HerdErrorCode> {
  const { inseminationId: id, fatherName, occurredOn } = input;
  const error = checkBreedingEvent(cow.animal, occurredOn, recording.today);
  if (error) return fail(error);
  return ok({
    id,
    cowId: cow.animal.id,
    fatherName: textOrNull(fatherName),
    occurredOn,
    ...registrationOf(recording),
  });
}

export function registerPregnancy(
  cow: AnimalRecords,
  insemination: Insemination,
  input: NewPregnancy,
  recording: Recording,
): Result<Pregnancy, HerdErrorCode> {
  const { pregnancyId: id, confirmedOn } = input;
  if (insemination.cowId !== cow.animal.id) return fail('DIFFERENT_COW');
  const error =
    checkBreedingEvent(cow.animal, confirmedOn, recording.today) ??
    checkOrder(confirmedOn, aroundPregnancy(cow, id, insemination.id));
  if (error) return fail(error);
  return ok({
    id,
    cowId: cow.animal.id,
    inseminationId: insemination.id,
    confirmedOn,
    ...registrationOf(recording),
  });
}

export function registerPregnancyLoss(
  cow: AnimalRecords,
  pregnancy: Pregnancy,
  input: NewPregnancyLoss,
  recording: Recording,
): Result<PregnancyLoss, HerdErrorCode> {
  const { pregnancyLossId: id, occurredOn } = input;
  if (pregnancy.cowId !== cow.animal.id) return fail('DIFFERENT_COW');
  if (cow.pregnancyLosses.some(({ pregnancyId }) => pregnancyId === pregnancy.id)) {
    return fail('ALREADY_RECORDED');
  }
  // The pregnancy already ended in a calving, so it cannot also have been lost.
  if (cow.calvings.some(({ inseminationId }) => inseminationId === pregnancy.inseminationId)) {
    return fail('ALREADY_RECORDED');
  }
  const error =
    checkBreedingEvent(cow.animal, occurredOn, recording.today) ??
    checkOrder(occurredOn, aroundLoss(cow, pregnancy.id));
  if (error) return fail(error);
  return ok({
    id,
    cowId: cow.animal.id,
    pregnancyId: pregnancy.id,
    occurredOn,
    ...registrationOf(recording),
  });
}

/** Also corrects the father of the calves born from this insemination. */
export function correctInseminationFather(
  insemination: Insemination,
  fatherName: string | null,
): Insemination {
  return { ...insemination, fatherName: textOrNull(fatherName) };
}
