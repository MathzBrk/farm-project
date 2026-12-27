import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { App } from '@/App';
import { ANIMAL } from '@/mock/sample-ids';
import { SampleHerd } from '@/mock/SampleHerd';

import { startAt } from '../../../test/start-at';

describe('EventsScreen', () => {
  it('counts the animals of each topic', () => {
    startAt('/events');

    render(<App />, { wrapper: SampleHerd });

    const tiles = screen.getAllByRole('listitem').map(({ textContent }) => textContent);
    expect(tiles).toEqual([
      '7Vão parirdeve parir logo',
      '1Esperando pegarinseminadas, ainda sem prenhez',
      '1Pariram em 2026crias deste ano',
      '1Mamandobezerros ainda com a mãe',
      '1Saídasvendas e mortes',
      '›Últimos registroso que aconteceu por último',
    ]);
  });

  it('still counts who calved this year after she leaves', async () => {
    startAt(`/animals/${ANIMAL.mimosa}/exit`);
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('radio', { name: /Morreu/ }));
    fireEvent.click(screen.getByRole('button', { name: /^Salvar/ }));

    fireEvent.click(await screen.findByRole('link', { name: 'Eventos' }));

    expect(screen.getByRole('link', { name: /Pariram em 2026/ })).toHaveTextContent('1');
  });

  it('counts an exit right after it is recorded', async () => {
    startAt(`/animals/${ANIMAL.estrela}/exit`);
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('radio', { name: /Morreu/ }));
    fireEvent.click(screen.getByRole('button', { name: /^Salvar/ }));

    fireEvent.click(await screen.findByRole('link', { name: 'Eventos' }));

    expect(screen.getByRole('link', { name: /Vão parir/ })).toHaveTextContent('6');
    expect(screen.getByRole('link', { name: /Saídas/ })).toHaveTextContent('2');
  });
});
