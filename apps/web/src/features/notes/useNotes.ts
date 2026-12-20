import type { Note } from '@family-herd/contracts/notes';
import { useCallback, useEffect, useState } from 'react';

import { listNotes } from './api';

type NotesState =
  | { status: 'loading' }
  | { status: 'error'; error: unknown }
  | { status: 'success'; notes: Note[] };

/**
 * Loads the notes and exposes `reload()`. A reload keeps the current list on screen
 * (no loading flash); only a retry after an error shows the loading state again.
 */
export function useNotes() {
  const [state, setState] = useState<NotesState>({ status: 'loading' });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    listNotes(controller.signal).then(
      (notes) => {
        setState({ status: 'success', notes });
      },
      (error: unknown) => {
        if (!controller.signal.aborted) setState({ status: 'error', error });
      },
    );
    // Aborts the stale request on reload, unmount and StrictMode's double effect.
    return () => {
      controller.abort();
    };
  }, [version]);

  const reload = useCallback(() => {
    setState((current) => (current.status === 'error' ? { status: 'loading' } : current));
    setVersion((current) => current + 1);
  }, []);

  return { state, reload };
}
