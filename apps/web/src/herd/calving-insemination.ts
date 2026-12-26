import type { AnimalRecords, Insemination, LocalDate } from '@family-herd/domain/herd';

/**
 * The insemination a calving on this day came from: the one that a pregnancy confirmed or else the
 * latest. Null when none was written down.
 */
export function inseminationOfCalving(cow: AnimalRecords, day: LocalDate): Insemination | null {
  const possible = possibleOn(cow, day).filter(
    ({ id }) => !cow.calvings.some(({ inseminationId }) => inseminationId === id),
  );
  const confirmed = possible.find(({ id }) =>
    cow.pregnancies.some(({ inseminationId }) => inseminationId === id),
  );
  return confirmed ?? possible[0] ?? null;
}

/** The insemination a pregnancy noticed on this day came from, or null. */
export const inseminationOfPregnancy = (cow: AnimalRecords, day: LocalDate): Insemination | null =>
  possibleOn(cow, day)[0] ?? null;

/** Latest first, since the last calving before the day and without the pregnancies that were lost. */
function possibleOn(cow: AnimalRecords, day: LocalDate): Insemination[] {
  const { inseminations, pregnancies, pregnancyLosses, calvings } = cow;
  const wasLost = ({ id }: Insemination) =>
    pregnancies.some(
      (pregnancy) =>
        pregnancy.inseminationId === id &&
        pregnancyLosses.some(({ pregnancyId }) => pregnancyId === pregnancy.id),
    );
  const calvedSince = ({ occurredOn }: Insemination) =>
    calvings.some((calving) => calving.occurredOn >= occurredOn && calving.occurredOn <= day);
  return inseminations
    .filter((insemination) => insemination.occurredOn <= day)
    .filter((insemination) => !wasLost(insemination) && !calvedSince(insemination))
    .toSorted((one, other) => other.occurredOn.localeCompare(one.occurredOn));
}
