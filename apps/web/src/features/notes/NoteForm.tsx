import { ErrorCode, type FieldErrors } from '@family-herd/contracts/errors';
import { type SubmitEvent, useState } from 'react';

import { ApiError } from '../../lib/http';
import { createNote } from './api';

/** Per-field messages sent by the API in VALIDATION_FAILED problems. */
function fieldErrors(error: unknown): FieldErrors {
  if (!(error instanceof ApiError) || error.code !== ErrorCode.VALIDATION_FAILED) return {};
  return error.fields;
}

export function NoteForm({ onCreated }: { onCreated: () => void }) {
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const titleErrors = fieldErrors(error).title ?? [];

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await createNote({ title, content: content || null });
      setTitle('');
      setContent('');
      onCreated();
    } catch (caught) {
      setError(caught); // already logged by the HTTP client
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={(event) => void handleSubmit(event)}>
      <label htmlFor="note-title">Title</label>
      <input
        id="note-title"
        required
        maxLength={120}
        value={title}
        aria-invalid={titleErrors.length > 0}
        aria-describedby={titleErrors.length > 0 ? 'note-title-errors' : undefined}
        onChange={(event) => {
          setTitle(event.target.value);
        }}
      />
      {titleErrors.length > 0 && (
        <ul id="note-title-errors">
          {titleErrors.map((message) => (
            <li key={message}>{message}</li>
          ))}
        </ul>
      )}

      <label htmlFor="note-content">Content</label>
      <textarea
        id="note-content"
        value={content}
        onChange={(event) => {
          setContent(event.target.value);
        }}
      />

      {error !== null && titleErrors.length === 0 && <p role="alert">Could not save the note.</p>}

      <button type="submit" disabled={submitting}>
        Add note
      </button>
    </form>
  );
}
