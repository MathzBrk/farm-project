import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { App } from '@/App';
import { ANIMAL } from '@/mock/sample-ids';
import { SampleHerd } from '@/mock/SampleHerd';

import { startAt } from '../../../../test/start-at';

describe('NotesTab', () => {
  it('shows each note with its day and author, latest first', () => {
    startAt(`/animals/${ANIMAL.mimosa}?tab=notes`);

    render(<App />, { wrapper: SampleHerd });

    const notes = screen.getAllByRole('listitem').map(({ textContent }) => textContent);
    expect(notes).toEqual([
      'OntemDei vermífugo na Mimosa e na Pintada. As duas comeram bem depois.JJunior',
      '28/11Mimosa com o úbere um pouco inchado. Veterinário passou remédio por 3 dias.JJunior',
    ]);
  });

  it('says what can be written when there is nothing yet', () => {
    startAt(`/animals/${ANIMAL.fumaca}?tab=notes`);

    render(<App />, { wrapper: SampleHerd });

    expect(screen.getByText(/^Nada anotado ainda/)).toBeInTheDocument();
  });

  it('offers no new note about an animal that left', () => {
    startAt(`/animals/${ANIMAL.malhada}?tab=notes`);

    render(<App />, { wrapper: SampleHerd });

    expect(screen.queryByRole('link', { name: /Anotar sobre/ })).not.toBeInTheDocument();
  });
});
