import type { Animal, LocalDate, Registration } from '@family-herd/domain/herd';

import { animalMention, semenLabel } from './animal-labels';
import type { AnimalView } from './animal-view';
import { type Birth, birthsOf, stillbornLabel } from './births';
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
    // What happens last comes first, for events recorded together.
    ...exitEntry(animal),
    ...(weaning ? [entryOf(weaning, weaning.occurredOn, 'Desmamou')] : []),
    ...birthsOf(records).flatMap(({ date, ...birth }) =>
      date === null
        ? []
        : [{ ...birth, date, title: 'Pariu', details: calvesLabel(birth, records.animal) }],
    ),
    ...pregnancyLosses.map((event) => entryOf(event, event.occurredOn, 'Perdeu a cria')),
    ...pregnancies.map((event) => entryOf(event, event.confirmedOn, 'Ficou prenhe')),
    ...inseminations.map((event) =>
      entryOf(event, event.occurredOn, 'Inseminação', semenLabel(event.fatherName)),
    ),
    ...birthEntry(animal, mother),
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

/** "Nasceu a Pintada", "Nasceram a Lua e o Sol" or "1 nasceu morto"; null when nobody wrote down the calves. */
function calvesLabel(
  { calves, stillbornCount }: Pick<Birth, 'calves' | 'stillbornCount'>,
  mother: Animal,
): string | null {
  const mentions = calves.map((calf) => animalMention(calf, mother));
  const born = `${mentions.length === 1 ? 'Nasceu' : 'Nasceram'} ${listFormat.format(mentions)}`;
  return (
    [
      ...(mentions.length > 0 ? [born] : []),
      ...(stillbornCount > 0 ? [stillbornLabel(stillbornCount)] : []),
    ].join(' · ') || null
  );
}

/** "a Lua, o Sol e a Flor" */
const listFormat = new Intl.ListFormat('pt-BR');
