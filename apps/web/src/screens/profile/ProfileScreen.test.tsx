import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { App } from '@/App';
import { ANIMAL } from '@/mock/sample-ids';
import { SampleHerd } from '@/mock/SampleHerd';

import { startAt } from '../../../test/start-at';

describe('ProfileScreen', () => {
  it('identifies the animal and its state', () => {
    startAt(`/animals/${ANIMAL.estrela31}`);

    render(<App />, { wrapper: SampleHerd });

    expect(screen.getByRole('heading', { name: 'Estrela' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Foto de Estrela' })).toBeInTheDocument();
    expect(screen.getByText('nº 031')).toBeInTheDocument();
    // Once as the state, once as a step of the cycle.
    expect(screen.getAllByText('Inseminada')).toHaveLength(2);
    expect(screen.getByText('Fêmea · Gir · 5 anos')).toBeInTheDocument();
  });

  it('shows a drawing in the place of the missing photo', () => {
    startAt(`/animals/${ANIMAL.morena}`);

    render(<App />, { wrapper: SampleHerd });

    expect(screen.getByRole('img', { name: 'Sem foto ainda' })).toBeInTheDocument();
  });

  it('says when, how and who registered the exit of an animal', () => {
    startAt(`/animals/${ANIMAL.malhada}`);

    render(<App />, { wrapper: SampleHerd });

    const notice = within(screen.getByRole('region', { name: 'Saiu da fazenda' }));
    expect(notice.getByText('Vendida em 30/06/2026')).toBeInTheDocument();
    expect(notice.getByText('R$ 4.800, para o vizinho')).toBeInTheDocument();
    expect(notice.getByText('registrado por Junior')).toBeInTheDocument();
  });

  it('says that an animal does not exist, with a way out', () => {
    startAt('/animals/ninguem');

    render(<App />, { wrapper: SampleHerd });

    expect(screen.getByRole('heading', { name: 'Não achamos este animal.' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver os animais' })).toBeInTheDocument();
  });

  it('goes back again from an animal reached with the forward button of the browser', async () => {
    startAt(`/animals/${ANIMAL.pintada}?tab=family`);
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('link', { name: /Mimosa/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Voltar' }));
    await screen.findByRole('heading', { name: 'Pintada' });
    window.history.forward();
    await screen.findByRole('heading', { name: 'Mimosa' });

    fireEvent.click(screen.getByRole('button', { name: 'Voltar' }));

    expect(await screen.findByRole('heading', { name: 'Pintada' })).toBeInTheDocument();
  });
});
