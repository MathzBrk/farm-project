import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { App } from '@/App';
import { ANIMAL } from '@/mock/sample-ids';
import { SampleHerd } from '@/mock/SampleHerd';

import { startAt } from '../../../test/start-at';

describe('WeaningForm', () => {
  it('weans a calf from its own profile', async () => {
    startAt(`/animals/${ANIMAL.pintada}`);
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('link', { name: 'Desmamou' }));

    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(await screen.findByText('Vazia')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Desmamou' })).not.toBeInTheDocument();
  });

  it("weans a calf from its mother's profile, and goes back there", async () => {
    startAt(`/animals/${ANIMAL.mimosa}`);
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('link', { name: 'Pintada desmamou' }));

    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(await screen.findByRole('heading', { name: 'Mimosa' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Pintada desmamou' })).not.toBeInTheDocument();
  });
});
