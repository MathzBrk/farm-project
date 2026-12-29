import type { LocalDate } from '@family-herd/domain/herd';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';

import { App } from '@/App';
import { animalViews } from '@/herd/animal-view';
import { HerdContext } from '@/herd/herd-context';
import { sampleHerd } from '@/mock/sample-herd';
import { ANIMAL } from '@/mock/sample-ids';
import { SampleHerd } from '@/mock/SampleHerd';

import { aHerd, NO_PHOTOS } from '../../../test/a-herd';
import { startAt } from '../../../test/start-at';
import { HomeScreen } from './HomeScreen';

const TODAY: LocalDate = '2026-12-14';

describe('HomeScreen', () => {
  it('greets the person, with the day and the farm', () => {
    startAt('/');

    render(<App />, { wrapper: SampleHerd });

    expect(screen.getByRole('heading', { name: 'Bom dia, Rosana' })).toBeInTheDocument();
    expect(screen.getByText('Segunda, 14 de dezembro · Fazenda Boa Vista')).toBeInTheDocument();
  });

  it('counts the cows about to calve', () => {
    startAt('/');

    render(<App />, { wrapper: SampleHerd });

    expect(screen.getByRole('heading', { name: 'Vão parir logo' })).toBeInTheDocument();
    expect(screen.getByText('6 animais')).toBeInTheDocument();
    expect(screen.getByText('4 podem parir nos próximos dias')).toBeInTheDocument();
  });

  it('shows by name the only cow about to calve', () => {
    const animals = animalViews(sampleHerd(TODAY), NO_PHOTOS, TODAY);
    const herd = aHerd({ animals: animals.filter(({ id }) => id === ANIMAL.estrela) });

    render(
      <HerdContext value={herd}>
        <HomeScreen />
      </HerdContext>,
      { wrapper: MemoryRouter },
    );

    const card = within(screen.getByRole('link', { name: /Vai parir logo/ }));
    expect(card.getByText('Estrela')).toBeInTheDocument();
    expect(card.getByText(/^Por volta de/)).toBeInTheDocument();
  });

  it('leaves out the last animals opened when there is none', () => {
    render(
      <HerdContext value={aHerd()}>
        <HomeScreen />
      </HerdContext>,
      { wrapper: MemoryRouter },
    );

    expect(screen.queryByText('Vistos por último')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Ver todos' })).not.toBeInTheDocument();
  });

  it('shows no card when no cow is about to calve', () => {
    render(
      <HerdContext value={aHerd()}>
        <HomeScreen />
      </HerdContext>,
      { wrapper: MemoryRouter },
    );

    expect(screen.queryByText(/parir logo/)).not.toBeInTheDocument();
  });

  it('opens the list of all the animals', () => {
    startAt('/');
    render(<App />, { wrapper: SampleHerd });

    fireEvent.click(screen.getByRole('link', { name: 'Ver todos' }));

    expect(screen.getByRole('heading', { name: 'Animais' })).toBeInTheDocument();
  });
});
