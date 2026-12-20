import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { ApiError } from '../../lib/http';
import { createNote } from './api';
import { NoteForm } from './NoteForm';

jest.mock('./api');

const createNoteMock = jest.mocked(createNote);

function renderForm() {
  const onCreated = jest.fn();
  render(<NoteForm onCreated={onCreated} />);
  return { user: userEvent.setup(), onCreated };
}

describe('NoteForm', () => {
  it('requires a title before submitting', () => {
    renderForm();

    expect(screen.getByLabelText('Title')).toBeRequired();
  });

  it('creates the note, clears the form and notifies the parent', async () => {
    createNoteMock.mockResolvedValue({
      id: '01999a3e-0000-7000-8000-000000000009',
      title: 'Buy milk',
      content: '2 litres',
      createdAt: '2026-09-26T12:00:00.000Z',
      updatedAt: '2026-09-26T12:00:00.000Z',
    });
    const { user, onCreated } = renderForm();

    await user.type(screen.getByLabelText('Title'), 'Buy milk');
    await user.type(screen.getByLabelText('Content'), '2 litres');
    await user.click(screen.getByRole('button', { name: 'Add note' }));

    await waitFor(() => {
      expect(screen.getByLabelText('Title')).toHaveValue('');
    });
    expect(screen.getByLabelText('Content')).toHaveValue('');
    expect(createNoteMock).toHaveBeenCalledWith({ title: 'Buy milk', content: '2 litres' });
    expect(onCreated).toHaveBeenCalledTimes(1);
  });

  it('shows VALIDATION_FAILED messages next to the title field', async () => {
    createNoteMock.mockRejectedValue(
      new ApiError({
        status: 400,
        code: 'VALIDATION_FAILED',
        detail: 'Invalid input',
        fields: { title: ['Title is too short'] },
      }),
    );
    const { user, onCreated } = renderForm();

    await user.type(screen.getByLabelText('Title'), 'x');
    await user.click(screen.getByRole('button', { name: 'Add note' }));

    expect(await screen.findByText('Title is too short')).toBeInTheDocument();
    expect(screen.getByLabelText('Title')).toHaveAttribute('aria-invalid', 'true');
    expect(createNoteMock).toHaveBeenCalledWith({ title: 'x', content: null });
    expect(onCreated).not.toHaveBeenCalled();
  });

  it('shows a generic message for other failures and keeps the input', async () => {
    createNoteMock.mockRejectedValue(new Error('offline'));
    const { user } = renderForm();

    await user.type(screen.getByLabelText('Title'), 'Keep me');
    await user.click(screen.getByRole('button', { name: 'Add note' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not save the note.');
    expect(screen.getByLabelText('Title')).toHaveValue('Keep me');
  });
});
