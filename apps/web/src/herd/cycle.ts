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
  readonly result: 'took' | 'didNotTake' | 'waiting';
}

/** Every insemination of the cow and whether she got pregnant from it, latest first. */
export function inseminationResults(
  { inseminations, pregnancies, calvings }: AnimalRecords,
  breeding: BreedingState,
): InseminationView[] {
  const resultOf = ({ id }: Insemination): InseminationView['result'] => {
    // A pregnancy that was lost still started here.
    if ([...pregnancies, ...calvings].some((event) => event.inseminationId === id)) return 'took';
    const isCurrent = breeding.type === 'inseminated' && breeding.insemination.id === id;
    return isCurrent ? 'waiting' : 'didNotTake';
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
