import { useSearchParams } from 'react-router';

import type { NoteFilter } from '@/herd/note-search';

/** The filter of the notes, kept in the address like the search. */
export function useNoteFilter(): [NoteFilter, (changes: Partial<NoteFilter>) => void] {
  const [params, setParams] = useSearchParams();
  const filter: NoteFilter = {
    animalId: params.get('animal') ?? '',
    period: params.get('period') ?? '',
    memberId: params.get('by') ?? '',
  };
  const change = (changes: Partial<NoteFilter>) => {
    const { animalId, period, memberId } = { ...filter, ...changes };
    const next = new URLSearchParams(params);
    for (const [name, value] of [
      ['animal', animalId],
      ['period', period],
      ['by', memberId],
    ] as const) {
      if (value) next.set(name, value);
      else next.delete(name);
    }
    setParams(next, { replace: true });
  };
  return [filter, change];
}
