import type { Note } from '@family-herd/contracts/notes';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { createNote, listNotes } from './api';
import { NotesPage } from './NotesPage';

jest.mock('./api');

const listNotesMock = jest.mocked(listNotes);
const createNoteMock = jest.mocked(createNote);

const NOTE: Note = {
  id: '01999a3e-0000-7000-8000-000000000001',
  title: 'First note',
  content: 'Hello there',
  createdAt: '2026-09-26T12:00:00.000Z',
  updatedAt: '2026-09-26T12:00:00.000Z',
};

describe('NotesPage', () => {
  it('shows a loading state first', () => {
    listNotesMock.mockReturnValue(new Promise(() => undefined));
    render(<NotesPage />);

    expect(screen.getByText('Loading notes…')).toBeInTheDocument();
  });

  it('shows an error message and retries on request', async () => {
    listNotesMock.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce([NOTE]);
    render(<NotesPage />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load notes');
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('heading', { name: 'First note' })).toBeInTheDocument();
  });

  it('shows an empty state when there are no notes', async () => {
    listNotesMock.mockResolvedValue([]);
    render(<NotesPage />);

    expect(await screen.findByText('No notes yet.')).toBeInTheDocument();
  });

  it('lists the notes', async () => {
    listNotesMock.mockResolvedValue([NOTE]);
    render(<NotesPage />);

    expect(await screen.findByRole('heading', { name: 'First note' })).toBeInTheDocument();
    expect(screen.getByText('Hello there')).toBeInTheDocument();
  });

  it('reloads the list after a note is created', async () => {
    const created = { ...NOTE, id: '01999a3e-0000-7000-8000-000000000002', title: 'Second' };
    listNotesMock.mockResolvedValueOnce([NOTE]).mockResolvedValueOnce([created, NOTE]);
    createNoteMock.mockResolvedValue(created);
    render(<NotesPage />);
    await screen.findByRole('heading', { name: 'First note' });

    await userEvent.type(screen.getByLabelText('Title'), 'Second');
    await userEvent.click(screen.getByRole('button', { name: 'Add note' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Second' })).toBeInTheDocument();
    });
  });
});
