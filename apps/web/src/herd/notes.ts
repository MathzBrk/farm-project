import type { Note } from '@family-herd/domain/herd';

import type { AnimalView } from './animal-view';
import { eventOrder, latestFirst } from './event-order';

/** Latest first. */
export const notesOf = ({ records }: AnimalView): Note[] =>
  records.notes
    .map((note) => ({ note, order: eventOrder(note.notedOn, note) }))
    .toSorted(latestFirst)
    .map(({ note }) => note);

/** "1 anotação" or "3 anotações" */
export const noteCount = (count: number): string =>
  count === 1 ? '1 anotação' : `${String(count)} anotações`;
