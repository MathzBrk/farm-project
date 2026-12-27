import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { App } from '@/App';
import { ANIMAL } from '@/mock/sample-ids';
import { SampleHerd } from '@/mock/SampleHerd';

import { startAt } from '../../../test/start-at';

const listed = () => screen.queryAllByRole('listitem').map((row) => row.textContent);

describe('SearchScreen', () => {
  it('starts with the last animals opened', () => {
    startAt(`/animals/${ANIMAL.fumaca}`);
    render(<App />, { wrapper: SampleHerd });

    window.history.pushState(null, '', '/search');
    fireEvent.popState(window);

    expect(listed()).toHaveLength(3);
    expect(listed()[0]).toContain('Fumaça');
  });

  it('shows the results while the person types, with the reason', () => {
    startAt('/search');
    render(<App />, { wrapper: SampleHerd });

    fireEvent.change(screen.getByRole('textbox', { name: 'Procurar' }), {
      target: { value: '31' },
    });

    expect(screen.getByRole('status')).toHaveTextContent('1 animal');
    expect(screen.getByText('achou pelo brinco 031')).toBeInTheDocument();
    expect(window.location.search).toBe('?q=31');
  });

  it('uses the name it suggested', () => {
    startAt('/search?q=estrla');
    render(<App />, { wrapper: SampleHerd });

    fireEvent.click(screen.getByRole('button', { name: 'Você quis dizer Estrela?' }));

    expect(screen.getByRole('textbox', { name: 'Procurar' })).toHaveValue('Estrela');
    expect(listed()).toHaveLength(2);
    expect(screen.getByRole('textbox', { name: 'Procurar' })).not.toHaveFocus();
  });

  it('says what else to try when nothing was found', () => {
    startAt('/search?q=trator');

    render(<App />, { wrapper: SampleHerd });

    expect(screen.getByRole('status')).toHaveTextContent('Nenhum animal encontrado.');
  });

  it('clears the text and is ready to type again', () => {
    startAt('/search?q=trator');
    render(<App />, { wrapper: SampleHerd });

    fireEvent.click(screen.getByRole('button', { name: 'Limpar' }));

    expect(screen.getByRole('textbox', { name: 'Procurar' })).toHaveValue('');
    expect(screen.getByRole('textbox', { name: 'Procurar' })).toHaveFocus();
  });

  it('goes back to the start when the app was opened here, even after typing', () => {
    startAt('/search');
    render(<App />, { wrapper: SampleHerd });
    fireEvent.change(screen.getByRole('textbox', { name: 'Procurar' }), {
      target: { value: 'mimosa' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Início' }));

    expect(window.location.pathname).toBe('/');
    expect(screen.getByRole('heading', { name: 'Bom dia, Rosana' })).toBeInTheDocument();
  });
});
