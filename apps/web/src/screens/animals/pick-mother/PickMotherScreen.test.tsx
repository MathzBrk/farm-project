import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { App } from '@/App';
import { ANIMAL } from '@/mock/sample-ids';
import { SampleHerd } from '@/mock/SampleHerd';

import { startAt } from '../../../../test/start-at';

describe('PickMotherScreen', () => {
  it('lists every female that can calve, the pregnant ones first', () => {
    startAt('/animals/pick-mother');

    render(<App />, { wrapper: SampleHerd });

    const states = screen
      .getAllByRole('listitem')
      .map((item) => within(item).getByText(/^(Prenhe|Inseminada|Vazia)$/).textContent);
    expect(states).toEqual([...Array<string>(7).fill('Prenhe'), 'Vazia', 'Inseminada']);
    expect(screen.queryByText('Pintada')).not.toBeInTheDocument();
  });

  it('starts the calving of the cow that was tapped', () => {
    startAt('/');
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('link', { name: 'Parto' }));

    fireEvent.click(screen.getByRole('link', { name: /Boneca/ }));

    expect(window.location.pathname).toBe(`/animals/${ANIMAL.boneca}/calving`);
    expect(screen.getByRole('heading', { name: 'Parto da Boneca' })).toBeInTheDocument();
  });

  it('gives up', () => {
    startAt('/animals/pick-mother');
    render(<App />, { wrapper: SampleHerd });

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(window.location.pathname).toBe('/');
  });

  it('says when no female has the typed name', () => {
    startAt('/animals/pick-mother?q=xyz');

    render(<App />, { wrapper: SampleHerd });

    expect(screen.getByText('Nenhuma fêmea com esse nome ou número.')).toBeInTheDocument();
  });
});
