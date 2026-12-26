import type {
  Animal,
  AnimalRecords,
  Calving,
  LocalDate,
  Registration,
} from '@family-herd/domain/herd';

import { animalMention, semenLabel } from './animal-labels';
import type { AnimalView } from './animal-view';
import { stillbornLabel } from './births';
import { eventOrder, latestFirst } from './event-order';
import { exitDetails, exitLabel } from './exit-labels';

export interface HistoryEntry {
  readonly id: string;
  readonly date: LocalDate;
  readonly title: string;
  readonly details: string | null;
  readonly registeredBy: string;
  /** Sorts the events: by day, then by when they were recorded. */
  readonly order: string;
}

/** Everything that happened to an animal, latest first. Photos and notes have their own places. */
export function historyOf({ records, mother }: AnimalView): HistoryEntry[] {
  const { animal, inseminations, pregnancies, pregnancyLosses, weaning } = records;
  return [
    ...birthEntry(animal, mother),
    ...inseminations.map((event) =>
      entryOf(event, event.occurredOn, 'Inseminação', semenLabel(event.fatherName)),
    ),
    ...pregnancies.map((event) => entryOf(event, event.confirmedOn, 'Ficou prenhe')),
    ...pregnancyLosses.map((event) => entryOf(event, event.occurredOn, 'Perdeu a cria')),
    ...records.calvings.map((event) =>
      entryOf(event, event.occurredOn, 'Pariu', calvesLabel(event, records)),
    ),
    ...(weaning ? [entryOf(weaning, weaning.occurredOn, 'Desmamou')] : []),
    ...exitEntry(animal),
  ].toSorted(latestFirst);
}

function entryOf(
  event: Registration & { readonly id: string },
  date: LocalDate,
  title: string,
  details: string | null = null,
): HistoryEntry {
  const { id, registeredBy } = event;
  return { id, date, title, details, registeredBy, order: eventOrder(date, event) };
}

function birthEntry(animal: Animal, mother: Animal | null): HistoryEntry[] {
  if (animal.bornOn === null) return [];
  const details =
    mother && `${animal.sex === 'F' ? 'Filha' : 'Filho'} d${animalMention(mother, null)}`;
  return [entryOf(animal, animal.bornOn, 'Nasceu', details)];
}

function exitEntry({ id, sex, exit }: Animal): HistoryEntry[] {
  if (!exit) return [];
  const event = { ...exit, id: `${id}-exit` };
  return [entryOf(event, exit.leftOn, exitLabel(exit, sex), exitDetails(exit))];
}

/** "Nasceu a Pintada", "Nasceram a Lua e o Sol" or "1 nasceu morto" */
function calvesLabel(
  { id, stillbornCount }: Calving,
  { animal: mother, offspring }: AnimalRecords,
): string {
  const mentions = offspring
    .filter(({ animal }) => animal.calvingId === id)
    .map(({ animal }) => animalMention(animal, mother));
  const born = `${mentions.length === 1 ? 'Nasceu' : 'Nasceram'} ${listFormat.format(mentions)}`;
  return [
    ...(mentions.length > 0 ? [born] : []),
    ...(stillbornCount > 0 ? [stillbornLabel(stillbornCount)] : []),
  ].join(' · ');
}

/** "a Lua, o Sol e a Flor" */
const listFormat = new Intl.ListFormat('pt-BR');
