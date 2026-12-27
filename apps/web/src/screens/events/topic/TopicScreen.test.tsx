import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it } from 'vitest';

import { App } from '@/App';
import { HerdContext } from '@/herd/herd-context';
import { ANIMAL } from '@/mock/sample-ids';
import { SampleHerd } from '@/mock/SampleHerd';

import { aHerd } from '../../../../test/a-herd';
import { startAt } from '../../../../test/start-at';
import { TopicScreen } from './TopicScreen';

describe('TopicScreen', () => {
  it('opens from the home screen, with the cows in groups and no exact day', () => {
    startAt('/');
    render(<App />, { wrapper: SampleHerd });

    fireEvent.click(screen.getByRole('link', { name: /Vão parir logo/ }));

    const groups = screen.getAllByRole('heading', { level: 2 }).map((title) => title.textContent);
    expect(groups).toEqual([
      'Nos próximos dias · 4 animais',
      'Nas próximas semanas · 2 animais',
      'Mais para frente · 1 animal',
    ]);
    screen.getAllByText(/dez\.|jan\.|mai\./).forEach((estimate) => {
      expect(estimate).toHaveTextContent(/^Por volta de/);
    });
  });

  it.each([
    ['waiting', 'Estrela nº 031', 'Inseminada em 01/12/2026', 'Junior'],
    ['calved', 'Mimosa nº 012', 'Pariu em 20/01/2026', 'Rosana'],
    ['nursing', 'Pintada sem brinco', 'Nasceu em 20/01/2026, filha da Mimosa', 'Rosana'],
    ['exits', 'Malhada nº 027', 'Vendida em 30/06/2026 · R$ 4.800, para o vizinho', 'Junior'],
  ])('says in "%s" why the animal is there and who registered it', (topic, name, info, member) => {
    startAt(`/events/${topic}`);

    render(<App />, { wrapper: SampleHerd });

    const row = within(screen.getByRole('listitem'));
    expect(
      row.getByText((_, element) => element?.tagName === 'P' && element.textContent === name),
    ).toBeInTheDocument();
    expect(row.getByText(info)).toBeInTheDocument();
    expect(row.getByText(member)).toBeInTheDocument();
  });

  it('lists the last records, each birth only once', () => {
    startAt('/events/latest');

    render(<App />, { wrapper: SampleHerd });

    expect(screen.getByText('12 registros · o que aconteceu por último')).toBeInTheDocument();
    expect(screen.getByText('01/12/2026 · Inseminação: Sêmen não anotado')).toBeInTheDocument();
    expect(screen.queryByText(/20\/01\/2026 · Nasceu/)).not.toBeInTheDocument();
  });

  it('opens the profile of an animal', () => {
    startAt('/events/nursing');
    render(<App />, { wrapper: SampleHerd });

    fireEvent.click(screen.getByRole('link', { name: /Pintada/ }));

    expect(window.location.pathname).toBe(`/animals/${ANIMAL.pintada}`);
  });

  it('says when a list is empty', () => {
    render(
      <HerdContext value={aHerd()}>
        <Routes>
          <Route path="/events/:topic" element={<TopicScreen />} />
        </Routes>
      </HerdContext>,
      {
        wrapper: ({ children }) => (
          <MemoryRouter initialEntries={['/events/calved']}>{children}</MemoryRouter>
        ),
      },
    );

    expect(screen.getByText('0 animais · crias deste ano')).toBeInTheDocument();
    expect(screen.getByText('Nenhum animal por enquanto.')).toBeInTheDocument();
  });

  it('says when the address is not of a topic', () => {
    startAt('/events/nothing');

    render(<App />, { wrapper: SampleHerd });

    expect(screen.getByText('Não achamos esta página.')).toBeInTheDocument();
  });
});
