import type { Animal, AnimalRecords, LocalDate, Registration } from '@family-herd/domain/herd';

import { eventOrder, latestFirst } from './event-order';

interface Birth {
  readonly id: string;
  /** 1 for the first time the cow calved. */
  readonly position: number;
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
  const recorded = calvings.map((calving): RecordedBirth => ({
    id: calving.id,
    date: calving.occurredOn,
    calves: calves.filter(({ calvingId }) => calvingId === calving.id),
    stillbornCount: calving.stillbornCount,
    registeredBy: calving.registeredBy,
    order: eventOrder(calving.occurredOn, calving),
  }));
  const births = [
    ...recorded,
    ...calves.filter(({ calvingId }) => calvingId === null).map(birthOf),
  ].toSorted(latestFirst);
  return births.map((birth, index) => {
    const previous = births[index + 1]?.date ?? '';
    return {
      ...birth,
      position: births.length - index,
      inseminationCount: inseminations.filter(
        ({ occurredOn }) =>
          birth.date !== null && occurredOn > previous && occurredOn <= birth.date,
      ).length,
    };
  });
}

const birthOf = (calf: Animal & Registration): RecordedBirth => ({
  id: calf.id,
  date: calf.bornOn,
  calves: [calf],
  stillbornCount: 0,
  registeredBy: calf.registeredBy,
  order: eventOrder(calf.bornOn ?? '', calf),
});

/** "1 nasceu morto" or "2 nasceram mortos" */
export const stillbornLabel = (count: number): string =>
  count === 1 ? '1 nasceu morto' : `${String(count)} nasceram mortos`;
