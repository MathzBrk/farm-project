import type { CalvingEstimate } from '@family-herd/domain/herd';

import type { AnimalView } from './animal-view';
import { aroundDate } from './dates';

export interface DueCow {
  readonly animal: AnimalView;
  readonly estimate: CalvingEstimate;
  /** Who recorded the pregnancy. */
  readonly registeredBy: string;
}

/** The pregnant cows on the farm, the ones expected first at the top. */
export function dueCows(animals: readonly AnimalView[]): DueCow[] {
  return animals
    .flatMap((animal) => {
      const { breeding, records } = animal;
      if (records.animal.exit || breeding.type !== 'pregnant') return [];
      const { expectedCalving, pregnancy } = breeding;
      return [{ animal, estimate: expectedCalving, registeredBy: pregnancy.registeredBy }];
    })
    .toSorted((one, other) => one.estimate.around.localeCompare(other.estimate.around));
}

/** The ones expected in the next days or weeks: the home screen shows only these. */
export const dueSoon = (animals: readonly AnimalView[]): DueCow[] =>
  dueCows(animals).filter(({ estimate }) => estimate.group !== 'later');

/** "4 podem parir nos próximos dias": how many are in the group that comes first. */
export function firstGroupLabel(cows: readonly DueCow[]): string {
  const first = cows[0]?.estimate.group;
  const count = cows.filter(({ estimate }) => estimate.group === first).length;
  const when = first === 'nextDays' ? 'nos próximos dias' : 'nas próximas semanas';
  return `${count === 1 ? '1 pode' : `${String(count)} podem`} parir ${when}`;
}

/** "Por volta de 15 de dez." */
export function estimateLabel({ around }: CalvingEstimate): string {
  const text = aroundDate(around);
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
}
