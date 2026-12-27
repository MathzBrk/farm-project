import { addDays, type LocalDate, type Note, plainText } from '@family-herd/domain/herd';

import type { AnimalView } from './animal-view';
import { eventOrder, latestFirst } from './event-order';
import { searchedWords } from './search';

/** Each one empty when it does not filter. */
export interface NoteFilter {
  readonly animalId: string;
  readonly period: string;
  readonly memberId: string;
}

export interface FoundNote {
  readonly note: Note;
  readonly animal: AnimalView;
}

/** All the notes of the herd, latest first. */
export const allNotes = (animals: readonly AnimalView[]): FoundNote[] =>
  animals
    .flatMap((animal) =>
      animal.records.notes.map((note) => ({ note, animal, order: eventOrder(note.notedOn, note) })),
    )
    .toSorted(latestFirst);

interface Period {
  /** How the address says it. */
  readonly value: string;
  readonly label: string;
  readonly startsOn: (today: LocalDate) => LocalDate;
}

export const PERIODS: readonly Period[] = [
  { value: 'week', label: 'Esta semana', startsOn: (today) => addDays(today, -6) },
  { value: 'month', label: 'Este mês', startsOn: (today) => `${today.slice(0, 7)}-01` },
  { value: 'quarter', label: 'Últimos 3 meses', startsOn: (today) => addDays(today, -91) },
];

/** The notes with every searched word, in the text or in the name of the animal. */
export function searchNotes(
  notes: readonly FoundNote[],
  query: string,
  filter: NoteFilter,
  today: LocalDate,
): FoundNote[] {
  const words = searchedWords(query);
  const since = PERIODS.find(({ value }) => value === filter.period)?.startsOn(today) ?? '';
  const passes = ({ note, animal }: FoundNote) =>
    note.notedOn >= since &&
    [animal.id, ''].includes(filter.animalId) &&
    [note.registeredBy, ''].includes(filter.memberId);
  return notes.filter((found) => {
    const text = plainText(`${found.note.body} ${found.animal.label}`);
    return passes(found) && words.every((word) => text.includes(word));
  });
}
