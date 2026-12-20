import { NoteForm } from './NoteForm';
import { NoteList } from './NoteList';
import { useNotes } from './useNotes';

export function NotesPage() {
  const { state, reload } = useNotes();

  return (
    <>
      <NoteForm onCreated={reload} />
      <NoteList state={state} onRetry={reload} />
    </>
  );
}
