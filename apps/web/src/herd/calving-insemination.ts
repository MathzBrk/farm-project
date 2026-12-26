import type { AnimalRecords, Insemination, LocalDate } from '@family-herd/domain/herd';

/**
 * The insemination a calving on this day came from: since the calving before it, the one that a
 * pregnancy confirmed or else the latest. Null when none was written down.
 */
export function inseminationOfCalving(
  { inseminations, pregnancies, pregnancyLosses, calvings }: AnimalRecords,
  day: LocalDate,
): Insemination | null {
  const wasLost = ({ id }: Insemination) =>
    pregnancies.some(
      (pregnancy) =>
        pregnancy.inseminationId === id &&
        pregnancyLosses.some(({ pregnancyId }) => pregnancyId === pregnancy.id),
    );
  const calvedBetween = ({ id, occurredOn }: Insemination) =>
    calvings.some(
      (calving) =>
        calving.inseminationId === id ||
        (calving.occurredOn >= occurredOn && calving.occurredOn <= day),
    );
  const possible = inseminations
    .filter((insemination) => insemination.occurredOn <= day)
    .filter((insemination) => !wasLost(insemination) && !calvedBetween(insemination))
    .toSorted((one, other) => other.occurredOn.localeCompare(one.occurredOn));
  const confirmed = possible.find(({ id }) =>
    pregnancies.some(({ inseminationId }) => inseminationId === id),
  );
  return confirmed ?? possible[0] ?? null;
}
