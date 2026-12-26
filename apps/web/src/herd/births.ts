import type { Animal, AnimalRecords, LocalDate } from '@family-herd/domain/herd';

import { eventOrder, latestFirst } from './event-order';

export interface Birth {
  readonly id: string;
  /** 1 for the first time the cow calved; null without a date, which could be any of them. */
  readonly position: number | null;
  /** Null when only the mother of the calf is known. */
  readonly date: LocalDate | null;
  readonly calves: readonly Animal[];
  readonly stillbornCount: number;
  /** How many inseminations it took since the birth before. */
  readonly inseminationCount: number;
  readonly registeredBy: string;
  /** Sorts the births by date. */
  readonly order: string;
}

type RecordedBirth = Omit<Birth, 'position' | 'inseminationCount'>;

/** Every birth of the cow, latest first: its calvings, and the calves without a calving recorded. */
export function birthsOf({ calvings, offspring, inseminations }: AnimalRecords): Birth[] {
  const calves = offspring.map(({ animal }) => animal);
  // A calf without its calving joins the one of the day it was born.
  const calvingOf = ({ calvingId, bornOn }: Animal) =>
    calvings.find(({ id, occurredOn }) =>
      calvingId === null ? occurredOn === bornOn : id === calvingId,
    );
  const births = [
    ...calvings.map((calving): RecordedBirth => ({
      id: calving.id,
      date: calving.occurredOn,
      calves: calves.filter((calf) => calvingOf(calf) === calving),
      stillbornCount: calving.stillbornCount,
      registeredBy: calving.registeredBy,
      order: eventOrder(calving.occurredOn, calving),
    })),
    ...birthsWithoutCalving(calves.filter((calf) => !calvingOf(calf))),
  ].toSorted(latestFirst);
  const datedCount = births.filter(({ date }) => date !== null).length;
  return births.map((birth, index) => {
    const { date } = birth;
    const previous = births[index + 1]?.date ?? '';
    return {
      ...birth,
      // The ones without a date are always the last.
      position: date === null ? null : datedCount - index,
      inseminationCount: inseminations.filter(
        ({ occurredOn }) => date !== null && occurredOn > previous && occurredOn <= date,
      ).length,
    };
  });
}

/** Calves born on the same day are twins. Without a date, nobody can tell. */
function birthsWithoutCalving(calves: readonly Animal[]): RecordedBirth[] {
  return calves.flatMap((calf, index) => {
    const isTwin = ({ bornOn }: Animal) => bornOn !== null && bornOn === calf.bornOn;
    if (calves.findIndex(isTwin) < index && calf.bornOn !== null) return [];
    return [
      {
        id: calf.id,
        date: calf.bornOn,
        calves: calf.bornOn === null ? [calf] : calves.filter(isTwin),
        stillbornCount: 0,
        registeredBy: calf.registeredBy,
        order: eventOrder(calf.bornOn ?? '', calf),
      },
    ];
  });
}

/** "1 nasceu morto" or "2 nasceram mortos" */
export const stillbornLabel = (count: number): string =>
  count === 1 ? '1 nasceu morto' : `${String(count)} nasceram mortos`;
