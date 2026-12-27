import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { App } from '@/App';
import { ANIMAL } from '@/mock/sample-ids';
import { SampleHerd } from '@/mock/SampleHerd';

import { startAt } from '../../../test/start-at';

describe('NoteForm', () => {
  it('says in whose name the note will be and waits for a text', () => {
    startAt(`/animals/${ANIMAL.mimosa}/note`);

    render(<App />, { wrapper: SampleHerd });

    expect(screen.getByRole('heading', { name: 'Anotar sobre a Mimosa' })).toBeInTheDocument();
    expect(screen.getByText('Vai ficar no nome de Rosana.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Escreva algo para guardar' })).toBeDisabled();
  });

  it('does not take a blank text', () => {
    startAt(`/animals/${ANIMAL.mimosa}/note`);
    render(<App />, { wrapper: SampleHerd });

    fireEvent.change(screen.getByLabelText('O que aconteceu'), { target: { value: '  \n ' } });

    expect(screen.getByRole('button', { name: 'Escreva algo para guardar' })).toBeDisabled();
  });

  it('waits for the date of another day', () => {
    startAt(`/animals/${ANIMAL.mimosa}/note`);
    render(<App />, { wrapper: SampleHerd });
    fireEvent.change(screen.getByLabelText('O que aconteceu'), { target: { value: 'Tossiu' } });

    fireEvent.click(screen.getByRole('radio', { name: 'Outro dia' }));

    expect(screen.getByRole('button', { name: 'Escolha o dia' })).toBeDisabled();
  });

  it('puts the note first on the profile', async () => {
    startAt(`/animals/${ANIMAL.mimosa}?tab=notes`);
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('link', { name: 'Anotar sobre a Mimosa' }));
    fireEvent.change(screen.getByLabelText('O que aconteceu'), {
      target: { value: 'Tomou a vacina.' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Guardar anotação' }));

    expect(await screen.findByText('Anotação guardada')).toBeInTheDocument();
    expect(screen.getByText('3 anotações')).toBeInTheDocument();
    const [first] = screen.getAllByRole('listitem');
    expect(first).toHaveTextContent('HojeTomou a vacina.RRosana');
  });
});
