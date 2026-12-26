import type { AnimalRecords, Insemination, LocalDate } from '@family-herd/domain/herd';

/**
 * The insemination a calving on this day came from: the latest, unless a pregnancy noticed after
 * it confirmed an earlier one. Null when none was written down.
 */
export function inseminationOfCalving(cow: AnimalRecords, day: LocalDate): Insemination | null {
  const possible = possibleOn(cow, day).filter(
    ({ id }) => !cow.calvings.some(({ inseminationId }) => inseminationId === id),
  );
  const latest = possible[0];
  if (!latest) return null;
  const confirmed = possible.find(({ id }) =>
    cow.pregnancies.some(
      ({ inseminationId, confirmedOn }) =>
        inseminationId === id && confirmedOn >= latest.occurredOn,
    ),
  );
  return confirmed ?? latest;
}

/** The insemination a pregnancy noticed on this day came from, or null. */
export const inseminationOfPregnancy = (cow: AnimalRecords, day: LocalDate): Insemination | null =>
  possibleOn(cow, day)[0] ?? null;

/** Latest first, since the last calving or lost pregnancy before the day. */
function possibleOn(cow: AnimalRecords, day: LocalDate): Insemination[] {
  const { inseminations, calvings } = cow;
  const lost = lostInseminations(cow).filter(({ occurredOn }) => occurredOn <= day);
  const endedByLoss = ({ occurredOn }: Insemination) =>
    lost.some((insemination) => occurredOn <= insemination.occurredOn);
  const calvedSince = ({ occurredOn }: Insemination) =>
    calvings.some((calving) => calving.occurredOn >= occurredOn && calving.occurredOn <= day);
  return inseminations
    .filter((insemination) => insemination.occurredOn <= day)
    .filter((insemination) => !endedByLoss(insemination) && !calvedSince(insemination))
    .toSorted((one, other) => other.occurredOn.localeCompare(one.occurredOn));
}

function lostInseminations({ inseminations, pregnancies, pregnancyLosses }: AnimalRecords) {
  const lost = pregnancies.filter(({ id }) =>
    pregnancyLosses.some(({ pregnancyId }) => pregnancyId === id),
  );
  return inseminations.filter(({ id }) => lost.some(({ inseminationId }) => inseminationId === id));
}
