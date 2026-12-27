import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { App } from '@/App';
import { ANIMAL } from '@/mock/sample-ids';
import { SampleHerd } from '@/mock/SampleHerd';

import { startAt } from '../../../../test/start-at';

describe('NoteResults', () => {
  it('opens from the search, with every note', () => {
    startAt('/search');
    render(<App />, { wrapper: SampleHerd });

    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Anotações' }));

    expect(screen.getByRole('status')).toHaveTextContent('Todas as anotações');
    expect(screen.getAllByRole('listitem')).toHaveLength(6);
  });

  it('highlights the searched word as it was written', () => {
    startAt('/search?in=notes');
    render(<App />, { wrapper: SampleHerd });

    fireEvent.change(screen.getByLabelText('Procurar'), { target: { value: 'remedio' } });

    expect(screen.getByRole('status')).toHaveTextContent('2 anotações');
    const marks = screen.getAllByText('remédio').map(({ tagName }) => tagName);
    expect(marks).toEqual(['MARK', 'MARK']);
  });

  it('says when nothing has the word', () => {
    startAt('/search?in=notes&q=zzz');

    render(<App />, { wrapper: SampleHerd });

    expect(screen.getByRole('status')).toHaveTextContent('Nenhuma anotação com isso.');
  });

  it('filters by animal, period and author together', () => {
    startAt('/search?in=notes');
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('button', { name: 'Filtrar' }));
    const sheet = within(screen.getByRole('dialog', { name: 'Filtrar anotações' }));
    fireEvent.click(sheet.getByRole('radio', { name: 'Mimosa' }));
    fireEvent.click(sheet.getByRole('radio', { name: 'Este mês' }));
    fireEvent.click(sheet.getByRole('radio', { name: 'Junior' }));

    fireEvent.click(sheet.getByRole('button', { name: 'Ver 1 anotação' }));

    expect(
      screen.getByRole('button', { name: 'Mimosa · Este mês · por Junior' }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
  });

  it('clears the whole filter at once', () => {
    startAt(`/search?in=notes&animal=${ANIMAL.mimosa}&period=week`);
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('button', { name: 'Filtrar' }));

    fireEvent.click(screen.getByRole('button', { name: 'Limpar' }));

    expect(window.location.search).toBe('?in=notes');
    expect(screen.getByRole('button', { name: 'Ver 6 anotações' })).toBeInTheDocument();
  });

  it('gives the focus back to "Filtrar" after the filter is cleared', async () => {
    startAt('/search?in=notes&period=week');
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('button', { name: 'Esta semana' }));
    fireEvent.click(screen.getByRole('button', { name: 'Limpar' }));

    fireEvent.click(screen.getByRole('button', { name: 'Ver 6 anotações' }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Filtrar' })).toHaveFocus();
    });
  });

  it('tells two animals with the same name apart by the tag', async () => {
    startAt(`/animals/${ANIMAL.estrela31}/note`);
    render(<App />, { wrapper: SampleHerd });
    fireEvent.change(screen.getByLabelText('O que aconteceu'), { target: { value: 'Mansa.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar anotação' }));
    await screen.findByText('Anotação guardada');
    fireEvent.click(screen.getByRole('link', { name: 'Início' }));
    fireEvent.click(screen.getByRole('link', { name: /Procurar por/ }));
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Anotações' }));

    fireEvent.click(screen.getByRole('button', { name: 'Filtrar' }));

    expect(screen.getByRole('radio', { name: 'Estrela · nº 031' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Estrela · sem brinco' })).toBeInTheDocument();
  });

  it('opens the notes of the animal', () => {
    startAt('/search?in=notes&q=brucelose');
    render(<App />, { wrapper: SampleHerd });

    fireEvent.click(screen.getByRole('link', { name: /Pintada/ }));

    expect(screen.getByRole('tab', { name: 'Anotações' })).toHaveAttribute('aria-selected', 'true');
  });
});
