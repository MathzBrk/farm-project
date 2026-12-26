import type { LocalDate } from '../local-date';
import { fail, ok, type Result } from '../result';
import type { HerdErrorCode } from './errors';
import type { NewNote, NoteChanges } from './inputs';
import type { Note, Recording } from './records';
import { registrationOf } from './registration';

/** The contracts refuse a blank body before it gets here. */
export function registerNote(
  { noteId: id, animalId, body, notedOn }: NewNote,
  recording: Recording,
): Result<Note, HerdErrorCode> {
  if (notedOn > recording.today) return fail('DATE_IN_FUTURE');
  return ok({ id, animalId, body: body.trim(), notedOn, ...registrationOf(recording) });
}

/** Keeps who wrote the note first. */
export function updateNote(
  note: Note,
  { body, notedOn }: NoteChanges,
  today: LocalDate,
): Result<Note, HerdErrorCode> {
  if (notedOn > today) return fail('DATE_IN_FUTURE');
  return ok({ ...note, body: body.trim(), notedOn });
}
