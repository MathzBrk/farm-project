import type { CreateNoteInput, Note } from '@template/contracts/notes';

import { http } from '../../lib/http';

export function listNotes(signal?: AbortSignal): Promise<Note[]> {
  return http<Note[]>('/notes', signal ? { signal } : {});
}

export function createNote(input: CreateNoteInput): Promise<Note> {
  return http<Note>('/notes', { method: 'POST', body: input });
}
