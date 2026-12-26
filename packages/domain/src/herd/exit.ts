import { fail, ok, type Result } from '../result';
import type { HerdErrorCode } from './errors';
import { checkEventDate } from './event-rules';
import { checkOrder, eventDates } from './history';
import type { NewExit } from './inputs';
import type { Animal, AnimalRecords, ExitDetails, Recording } from './records';
import { registrationOf } from './registration';
import { textOrNull } from './text';

/** The animal was sold or died. */
export function registerExit(
  records: AnimalRecords,
  input: NewExit,
  recording: Recording,
): Result<Animal, HerdErrorCode> {
  const { animal } = records;
  if (animal.exit !== null) return fail('ALREADY_RECORDED');
  const error =
    checkEventDate(animal, input.leftOn, recording.today) ??
    checkOrder(input.leftOn, { before: eventDates(records), after: [] });
  if (error) return fail(error);

  const exit = { ...exitDetails(input), leftOn: input.leftOn, ...registrationOf(recording) };
  return ok({ ...animal, exit });
}

/** The animal is back on the farm, as if the exit had never been recorded. */
export function undoExit(animal: Animal): Animal {
  return { ...animal, exit: null };
}

function exitDetails(input: NewExit): ExitDetails {
  return input.reason === 'sold'
    ? {
        reason: 'sold',
        salePriceInCents: input.salePriceInCents,
        buyer: textOrNull(input.buyer),
      }
    : { reason: 'died', deathCause: textOrNull(input.deathCause) };
}
