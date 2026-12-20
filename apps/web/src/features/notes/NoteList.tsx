import type { useNotes } from './useNotes';

interface NoteListProps {
  state: ReturnType<typeof useNotes>['state'];
  onRetry: () => void;
}

export function NoteList({ state, onRetry }: NoteListProps) {
  if (state.status === 'loading') return <p>Loading notes…</p>;

  if (state.status === 'error') {
    return (
      <div role="alert">
        <p>Could not load notes.</p>
        <button type="button" onClick={onRetry}>
          Try again
        </button>
      </div>
    );
  }

  if (state.notes.length === 0) return <p>No notes yet.</p>;

  return (
    <ul>
      {state.notes.map((note) => (
        <li key={note.id}>
          <h2>{note.title}</h2>
          {note.content && <p>{note.content}</p>}
          <time dateTime={note.createdAt}>{new Date(note.createdAt).toLocaleString()}</time>
        </li>
      ))}
    </ul>
  );
}
