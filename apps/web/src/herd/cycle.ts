import type {
  AnimalRecords,
  BreedingState,
  Insemination,
  LocalDate,
} from '@family-herd/domain/herd';

import { aroundDate, fullDate, shortDate } from './dates';
import { eventOrder, latestFirst } from './event-order';

interface InseminationView {
  readonly insemination: Insemination;
  /** 1 for the first one of the cow. */
  readonly position: number;
  /** Unknown when a calving after it does not say which insemination it came from. */
  readonly result: 'took' | 'didNotTake' | 'waiting' | 'unknown';
}

/** Every insemination of the cow and whether she got pregnant from it, latest first. */
export function inseminationResults(
  { animal, inseminations, pregnancies, calvings }: AnimalRecords,
  breeding: BreedingState,
): InseminationView[] {
  const byDate = calvings.toSorted((one, other) => one.occurredOn.localeCompare(other.occurredOn));
  const resultOf = ({ id, occurredOn }: Insemination): InseminationView['result'] => {
    // A pregnancy that was lost still started here.
    if ([...pregnancies, ...calvings].some((event) => event.inseminationId === id)) return 'took';
    const isCurrent = breeding.type === 'inseminated' && breeding.insemination.id === id;
    // Nobody waits for a cow that left the farm.
    if (isCurrent) return animal.exit === null ? 'waiting' : 'unknown';
    const nextCalving = byDate.find((calving) => calving.occurredOn >= occurredOn);
    return nextCalving?.inseminationId === null ? 'unknown' : 'didNotTake';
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
  const { calvings, pregnancyLosses, inseminations } = records;
  const lastEnd = [...calvings, ...pregnancyLosses].map(({ occurredOn }) => occurredOn).toSorted();
  const since = lastEnd.at(-1) ?? '';
  const times = inseminations.filter(
    ({ occurredOn }) => occurredOn > since && occurredOn <= current.occurredOn,
  ).length;
  return times > 1
    ? `${String(times)} vezes, última ${shortDate(current.occurredOn, today)}`
    : `em ${fullDate(current.occurredOn)}`;
}

function currentInsemination(
  { inseminations }: AnimalRecords,
  breeding: BreedingState,
): Insemination | null {
  if (breeding.type === 'open') return null;
  if (breeding.type === 'inseminated') return breeding.insemination;
  return inseminations.find(({ id }) => id === breeding.pregnancy.inseminationId) ?? null;
}
