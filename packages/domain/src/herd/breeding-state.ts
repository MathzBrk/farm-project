import { addDays, daysBetween, type LocalDate } from '../local-date';
import type { BreedingState, CalvingEstimate } from './derived';
import type { AnimalRecords, Calving, Insemination, Pregnancy, Registration } from './records';
import { ascending } from './sorting';

/** Days from an insemination to the calving, on average. */
const GESTATION_DAYS = 285;
const NEXT_DAYS = 7;
const NEXT_WEEKS = 30;

/** Around when the cow calves. A date that has passed still counts as the next few days. */
export function calvingEstimate(inseminatedOn: LocalDate, today: LocalDate): CalvingEstimate {
  const around = addDays(inseminatedOn, GESTATION_DAYS);
  const daysLeft = daysBetween(today, around);
  if (daysLeft <= NEXT_DAYS) return { around, group: 'nextDays' };
  return { around, group: daysLeft <= NEXT_WEEKS ? 'nextWeeks' : 'later' };
}

/** A female that has calved is a cow; before that, a heifer. */
export function femaleKind({ calvings }: AnimalRecords): 'cow' | 'heifer' {
  return calvings.length > 0 ? 'cow' : 'heifer';
}

/** Reads the cow's events from the oldest to the latest, whatever order they were recorded in. */
export function breedingState(cow: AnimalRecords, today: LocalDate): BreedingState {
  return eventsOf(cow, today)
    .toSorted(ascending(({ order }) => order))
    .reduce<BreedingState>((state, { next }) => next(state), { type: 'open' });
}

type StateEvent = {
  readonly order: string;
  readonly next: (state: BreedingState) => BreedingState;
};

/**
 * On the same day: what was recorded first, then the order in which the events can happen.
 * The id settles an exact tie the same way on every phone and on the server.
 */
const orderOf = (
  date: LocalDate,
  { id, registeredAt }: Registration & { readonly id: string },
  step: '1' | '2' | '3' | '4',
) => `${date} ${registeredAt} ${step} ${id}`;

function eventsOf(cow: AnimalRecords, today: LocalDate): StateEvent[] {
  const { inseminations, pregnancies, calvings } = cow;
  const losses = lossesOf(cow);
  return [
    ...inseminations.map((insemination) => ({
      order: orderOf(insemination.occurredOn, insemination, '1'),
      next: (): BreedingState => ({ type: 'inseminated', insemination }),
    })),
    ...pregnancies.flatMap((pregnancy) => {
      const insemination = inseminations.find(({ id }) => id === pregnancy.inseminationId);
      if (!insemination || calvedBetween(insemination, pregnancy, calvings)) return [];
      const order = orderOf(pregnancy.confirmedOn, pregnancy, '2');
      // Another phone's copy of a pregnancy, confirmed after its loss, does not bring it back.
      if (losses.some((loss) => loss.order < order && endedBy(loss, insemination))) return [];
      const expectedCalving = calvingEstimate(insemination.occurredOn, today);
      return {
        order,
        next: (): BreedingState => ({ type: 'pregnant', pregnancy, expectedCalving }),
      };
    }),
    ...losses.map((loss) => ({
      order: loss.order,
      // A cow has one pregnancy at a time, so any loss ends it, even when two phones recorded
      // it twice. It does not cancel an insemination made since, only the one it goes back to:
      // a slow clock may put the loss before its own pregnancy on the same day.
      next: (state: BreedingState): BreedingState =>
        state.type === 'inseminated' && !endedBy(loss, state.insemination)
          ? state
          : { type: 'open' },
    })),
    ...calvings.map((calving) => ({
      order: orderOf(calving.occurredOn, calving, '4'),
      next: (): BreedingState => ({ type: 'open' }),
    })),
  ];
}

/** A pregnancy confirmed late, after the cow had already calved, says nothing about today. */
const calvedBetween = (
  { occurredOn }: Insemination,
  { confirmedOn }: Pregnancy,
  calvings: readonly Calving[],
) =>
  calvings.some((calving) => calving.occurredOn > occurredOn && calving.occurredOn <= confirmedOn);

type Loss = { readonly order: string; readonly inseminatedOn: LocalDate | null };

/** Each loss with the date of the insemination it goes back to. */
const lossesOf = ({ inseminations, pregnancies, pregnancyLosses }: AnimalRecords): Loss[] =>
  pregnancyLosses.map((loss) => {
    const pregnancy = pregnancies.find(({ id }) => id === loss.pregnancyId);
    const insemination = inseminations.find(({ id }) => id === pregnancy?.inseminationId);
    return {
      order: orderOf(loss.occurredOn, loss, '3'),
      inseminatedOn: insemination?.occurredOn ?? null,
    };
  });

const endedBy = ({ inseminatedOn }: Loss, { occurredOn }: Insemination) =>
  inseminatedOn !== null && occurredOn <= inseminatedOn;
