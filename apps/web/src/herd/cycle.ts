import {
  type AnimalRecords,
  type BreedingState,
  breedingState,
  type Insemination,
  type LocalDate,
} from '@family-herd/domain/herd';

import { birthsOf } from './births';
import { aroundDate, fullDate, shortDate } from './dates';
import { eventOrder, latestFirst } from './event-order';

interface InseminationView {
  readonly insemination: Insemination;
  /** 1 for the first one of the cow. */
  readonly position: number;
  /** Unknown when nobody wrote down which insemination the birth after it came from. */
  readonly result: 'took' | 'didNotTake' | 'waiting' | 'unknown';
}

/** Every insemination of the cow and whether she got pregnant from it, latest first. */
export function inseminationResults(
  records: AnimalRecords,
  breeding: BreedingState,
): InseminationView[] {
  const { animal, inseminations, pregnancies, calvings } = records;
  const births = birthsOf(records);
  const resultOf = ({ id, occurredOn }: Insemination): InseminationView['result'] => {
    // A pregnancy that was lost still started here.
    if ([...pregnancies, ...calvings].some((event) => event.inseminationId === id)) return 'took';
    const isCurrent = breeding.type === 'inseminated' && breeding.insemination.id === id;
    // Nobody waits for a cow that left the farm.
    if (isCurrent) return animal.exit === null ? 'waiting' : 'unknown';
    const nextBirth = births.findLast(({ date }) => date !== null && date >= occurredOn);
    if (!nextBirth) return 'didNotTake';
    const calving = calvings.find((other) => other.id === nextBirth.id);
    return calving?.inseminationId ? 'didNotTake' : 'unknown';
  };
  return inseminations
    .map((insemination) => ({
      insemination,
      order: eventOrder(insemination.occurredOn, insemination),
    }))
    .toSorted(latestFirst)
    .map(({ insemination }, index) => ({
      insemination,
      position: inseminations.length - index,
      result: resultOf(insemination),
    }));
}

interface CycleStep {
  readonly label: string;
  readonly isDone: boolean;
  readonly details: string;
}

/** The steps from the insemination to the calving, for where the cow is now. */
export function cycleSteps(
  records: AnimalRecords,
  breeding: BreedingState,
  today: LocalDate,
): CycleStep[] {
  const isPregnant = breeding.type === 'pregnant';
  const waiting = breeding.type === 'inseminated' ? 'esperando confirmar' : '';
  return [
    {
      label: 'Inseminada',
      isDone: breeding.type !== 'open',
      details: inseminatedWhen(records, breeding, today),
    },
    {
      label: 'Prenhe',
      isDone: isPregnant,
      details: isPregnant ? `desde ${shortDate(breeding.pregnancy.confirmedOn, today)}` : waiting,
    },
    {
      label: 'Pariu',
      isDone: false,
      details: isPregnant ? aroundDate(breeding.expectedCalving.around) : '',
    },
  ];
}

/** "em 01/12/2026" or "2 vezes, última 05/03" */
function inseminatedWhen(
  records: AnimalRecords,
  breeding: BreedingState,
  today: LocalDate,
): string {
  const current = currentInsemination(records, breeding);
  if (!current) return 'ainda não';
  const times = timesInseminated(records, current);
  return times > 1
    ? `${String(times)} vezes, última ${shortDate(current.occurredOn, today)}`
    : `em ${fullDate(current.occurredOn)}`;
}

/** How many times since she last calved or lost a calf, up to this one. */
export function timesInseminated(records: AnimalRecords, current: Insemination): number {
  const { pregnancyLosses, inseminations } = records;
  const ends = [
    ...birthsOf(records).map(({ date }) => date ?? ''),
    ...pregnancyLosses.map(({ occurredOn }) => occurredOn),
  ].toSorted();
  const since = ends.at(-1) ?? '';
  return inseminations.filter(
    ({ occurredOn }) => occurredOn > since && occurredOn <= current.occurredOn,
  ).length;
}

function currentInsemination(
  { inseminations }: AnimalRecords,
  breeding: BreedingState,
): Insemination | null {
  if (breeding.type === 'open') return null;
  if (breeding.type === 'inseminated') return breeding.insemination;
  return inseminations.find(({ id }) => id === breeding.pregnancy.inseminationId) ?? null;
}

interface NoticedPregnancy {
  readonly inseminatedOn: LocalDate;
  readonly confirmedOn: LocalDate;
}

/** Whether a pregnancy written down now is the one of today, and not one that already ended. */
export function isStillPregnant(
  records: AnimalRecords,
  { inseminatedOn, confirmedOn }: NoticedPregnancy,
  today: LocalDate,
): boolean {
  // After everything else recorded on the same day.
  const event = { cowId: records.animal.id, registeredBy: '', registeredAt: `${today}Z` };
  const insemination = { ...event, id: 'new', fatherName: null, occurredOn: inseminatedOn };
  const pregnancy = { ...event, id: 'new', inseminationId: 'new', confirmedOn };
  const after = {
    ...records,
    inseminations: [...records.inseminations, insemination],
    pregnancies: [...records.pregnancies, pregnancy],
  };
  return breedingState(after, today).type === 'pregnant';
}
