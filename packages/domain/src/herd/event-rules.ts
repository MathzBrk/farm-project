import type { LocalDate } from '../local-date';
import type { HerdErrorCode } from './errors';
import type { Animal } from './records';

/** Something that happened to the animal: not in the future, before its birth or after its exit. */
export function checkEventDate(
  { bornOn, exit }: Animal,
  date: LocalDate,
  today: LocalDate,
): HerdErrorCode | null {
  if (date > today) return 'DATE_IN_FUTURE';
  if (bornOn !== null && date < bornOn) return 'DATE_OUT_OF_ORDER';
  if (exit !== null && date > exit.leftOn) return 'AFTER_EXIT';
  return null;
}

/** Only females are inseminated, get pregnant or calve. */
export function checkBreedingEvent(
  animal: Animal,
  date: LocalDate,
  today: LocalDate,
): HerdErrorCode | null {
  return animal.sex === 'F' ? checkEventDate(animal, date, today) : 'NOT_FEMALE';
}
