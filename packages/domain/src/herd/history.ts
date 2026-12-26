import type { LocalDate } from '../local-date';
import type { HerdErrorCode } from './errors';
import type { AnimalRecords } from './records';

type BreedingEvents = Pick<
  AnimalRecords,
  'inseminations' | 'pregnancies' | 'pregnancyLosses' | 'calvings'
>;

/** Also fills in `Offspring.hasBreedingEvents` when the caller loads a mother's calves. */
export function hasBreedingEvents(events: BreedingEvents): boolean {
  return [events.inseminations, events.pregnancies, events.pregnancyLosses, events.calvings].some(
    (records) => records.length > 0,
  );
}

/** When things happened to the animal. Photos and notes do not count: they may come later. */
export function eventDates(records: AnimalRecords): LocalDate[] {
  return [
    ...records.inseminations.map(({ occurredOn }) => occurredOn),
    ...records.pregnancies.map(({ confirmedOn }) => confirmedOn),
    ...records.pregnancyLosses.map(({ occurredOn }) => occurredOn),
    ...records.calvings.map(({ occurredOn }) => occurredOn),
    ...(records.weaning ? [records.weaning.occurredOn] : []),
  ];
}

/** Every known date that cannot be before the animal's birth. */
export function datesAfterBirth(records: AnimalRecords): LocalDate[] {
  const { exit } = records.animal;
  return [
    ...eventDates(records),
    ...records.offspring.flatMap(({ animal }) => animal.bornOn ?? []),
    ...(exit ? [exit.leftOn] : []),
  ];
}

/** The dates of the linked records: none in `before` may be later, none in `after` earlier. */
export type LinkedDates = {
  readonly before: readonly LocalDate[];
  readonly after: readonly LocalDate[];
};

export function checkOrder(date: LocalDate, { before, after }: LinkedDates): HerdErrorCode | null {
  const inOrder = before.every((other) => other <= date) && after.every((other) => other >= date);
  return inOrder ? null : 'DATE_OUT_OF_ORDER';
}

// A cow's linked events happen in this order: insemination, pregnancy, then loss or calving.

const inseminationDates = (cow: AnimalRecords, inseminationId: string | null) =>
  cow.inseminations.filter(({ id }) => id === inseminationId).map(({ occurredOn }) => occurredOn);

const pregnancyDates = (cow: AnimalRecords, inseminationId: string | null) =>
  cow.pregnancies
    .filter((pregnancy) => pregnancy.inseminationId === inseminationId)
    .map(({ confirmedOn }) => confirmedOn);

const calvingDates = (cow: AnimalRecords, inseminationId: string) =>
  cow.calvings
    .filter((calving) => calving.inseminationId === inseminationId)
    .map(({ occurredOn }) => occurredOn);

export function aroundInsemination(cow: AnimalRecords, inseminationId: string): LinkedDates {
  return {
    before: [],
    after: [...pregnancyDates(cow, inseminationId), ...calvingDates(cow, inseminationId)],
  };
}

export function aroundPregnancy(
  cow: AnimalRecords,
  pregnancyId: string,
  inseminationId: string,
): LinkedDates {
  const losses = cow.pregnancyLosses.filter((loss) => loss.pregnancyId === pregnancyId);
  return {
    before: inseminationDates(cow, inseminationId),
    after: [...losses.map(({ occurredOn }) => occurredOn), ...calvingDates(cow, inseminationId)],
  };
}

export function aroundLoss(cow: AnimalRecords, pregnancyId: string): LinkedDates {
  const pregnancies = cow.pregnancies.filter(({ id }) => id === pregnancyId);
  return { before: pregnancies.map(({ confirmedOn }) => confirmedOn), after: [] };
}

export function aroundCalving(cow: AnimalRecords, inseminationId: string | null): LinkedDates {
  return {
    before: [...inseminationDates(cow, inseminationId), ...pregnancyDates(cow, inseminationId)],
    after: [],
  };
}
