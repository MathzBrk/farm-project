import type { LocalDate } from '@family-herd/domain/herd';

import { animalCount, animalMention } from './animal-labels';
import type { AnimalView } from './animal-view';
import { birthsOf } from './births';
import { timesInseminated } from './cycle';
import { fullDate, yearOf } from './dates';
import { dueCows, estimateLabel } from './due-soon';
import { latestFirst } from './event-order';
import { exitDetails, exitLabel } from './exit-labels';
import { historyOf } from './history';

/** An animal in a topic, with the reason it is there. */
export interface TopicItem {
  readonly id: string;
  readonly animal: AnimalView;
  readonly info: string;
  readonly registeredBy: string;
  /** Items with the same one are shown together. */
  readonly group?: string;
}

/** A question the family asks about the whole herd, already answered. */
export interface Topic {
  /** Its place in the address. */
  readonly slug: string;
  readonly label: string;
  readonly details: string;
  readonly count: string;
  readonly items: readonly TopicItem[];
}

const LATEST_COUNT = 12;

export function topicsOf(animals: readonly AnimalView[], today: LocalDate): Topic[] {
  const onFarm = animals.filter(({ records }) => records.animal.exit === null);
  const exits = exitItems(animals);
  const latest = latestItems(animals);
  return [
    animalTopic('due', 'Vão parir', 'deve parir logo', dueItems(onFarm)),
    animalTopic('waiting', 'Esperando pegar', 'inseminadas, ainda sem prenhez', waiting(onFarm)),
    animalTopic(
      'calved',
      `Pariram em ${yearOf(today)}`,
      'crias deste ano',
      calvedItems(onFarm, yearOf(today)),
    ),
    animalTopic('nursing', 'Mamando', 'bezerros ainda com a mãe', nursingItems(onFarm)),
    animalTopic('exits', 'Saídas', 'vendas e mortes', exits),
    {
      slug: 'latest',
      label: 'Últimos registros',
      details: 'tudo o que foi anotado',
      count: latest.length === 1 ? '1 registro' : `${String(latest.length)} registros`,
      items: latest,
    },
  ];
}

const animalTopic = (
  slug: string,
  label: string,
  details: string,
  items: readonly TopicItem[],
): Topic => ({ slug, label, details, count: animalCount(items.length), items });

const GROUPS = {
  nextDays: 'Nos próximos dias',
  nextWeeks: 'Nas próximas semanas',
  later: 'Mais para frente',
};

function dueItems(animals: readonly AnimalView[]): TopicItem[] {
  const cows = dueCows(animals);
  return cows.map(({ animal, estimate, registeredBy }) => {
    const count = cows.filter((cow) => cow.estimate.group === estimate.group).length;
    return {
      id: animal.id,
      animal,
      info: estimateLabel(estimate),
      registeredBy,
      group: `${GROUPS[estimate.group]} · ${count === 1 ? '1 vaca' : `${String(count)} vacas`}`,
    };
  });
}

/** Who has waited longer comes first. */
function waiting(animals: readonly AnimalView[]): TopicItem[] {
  return animals
    .flatMap((animal) => {
      const { breeding, records, id } = animal;
      if (breeding.type !== 'inseminated') return [];
      const { occurredOn, registeredBy } = breeding.insemination;
      const times = timesInseminated(records, breeding.insemination);
      const info = `Inseminada em ${fullDate(occurredOn)}${times > 1 ? ` (${String(times)}ª vez)` : ''}`;
      return [{ id, animal, info, registeredBy, date: occurredOn }];
    })
    .toSorted((one, other) => one.date.localeCompare(other.date));
}

function calvedItems(animals: readonly AnimalView[], year: string): TopicItem[] {
  return animals
    .flatMap((animal) => {
      const birth = birthsOf(animal.records)[0];
      if (!birth?.date || yearOf(birth.date) !== year) return [];
      const { date, registeredBy, order } = birth;
      return [{ id: animal.id, animal, info: `Pariu em ${fullDate(date)}`, registeredBy, order }];
    })
    .toSorted(latestFirst);
}

function nursingItems(animals: readonly AnimalView[]): TopicItem[] {
  return animals.flatMap((animal) => {
    const { id, isNursing, mother, records } = animal;
    const { bornOn, sex, registeredBy } = records.animal;
    if (!isNursing || bornOn === null || mother === null) return [];
    const child = `${sex === 'F' ? 'filha' : 'filho'} d${animalMention(mother, null)}`;
    return [{ id, animal, info: `Nasceu em ${fullDate(bornOn)}, ${child}`, registeredBy }];
  });
}

function exitItems(animals: readonly AnimalView[]): TopicItem[] {
  return animals
    .flatMap((animal) => {
      const { exit, sex } = animal.records.animal;
      if (!exit) return [];
      const left = `${exitLabel(exit, sex)} em ${fullDate(exit.leftOn)}`;
      const info = [left, exitDetails(exit)].filter((part) => part !== null).join(' · ');
      return [{ id: animal.id, animal, info, registeredBy: exit.registeredBy, order: exit.leftOn }];
    })
    .toSorted(latestFirst);
}

/** What happened last in the herd. A birth shows once, in the calving of the mother. */
function latestItems(animals: readonly AnimalView[]): TopicItem[] {
  return animals
    .flatMap((animal) =>
      historyOf(animal)
        .filter(({ id }) => animal.mother === null || id !== animal.id)
        .map(({ id, date, title, details, registeredBy, order }) => ({
          id,
          animal,
          info: `${fullDate(date)} · ${title}${details === null ? '' : `: ${details}`}`,
          registeredBy,
          order,
        })),
    )
    .toSorted(latestFirst)
    .slice(0, LATEST_COUNT);
}
