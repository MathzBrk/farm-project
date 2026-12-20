import { render, screen } from '@testing-library/react';

import { App } from './App';
import { listNotes } from './features/notes/api';

jest.mock('./features/notes/api');

describe('App', () => {
  it('renders the page heading and the notes page', async () => {
    jest.mocked(listNotes).mockResolvedValue([]);
    render(<App />);

    expect(screen.getByRole('heading', { name: 'Notes' })).toBeInTheDocument();
    expect(await screen.findByText('No notes yet.')).toBeInTheDocument();
  });
});
