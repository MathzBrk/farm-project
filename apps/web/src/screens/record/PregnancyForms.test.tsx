import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { App } from '@/App';
import { ANIMAL } from '@/mock/sample-ids';
import { SampleHerd } from '@/mock/SampleHerd';

import { startAt } from '../../../test/start-at';

describe('PregnancyForm', () => {
  it('makes an inseminated cow pregnant', async () => {
    startAt(`/animals/${ANIMAL.estrela31}`);
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('link', { name: 'Ficou prenhe' }));

    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(await screen.findByText('Pegou')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Ficou prenhe' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Perdeu a cria' })).toBeInTheDocument();
  });

  it('cannot save for a cow without an insemination', () => {
    startAt(`/animals/${ANIMAL.boneca}/record/pregnancy`);

    render(<App />, { wrapper: SampleHerd });

    expect(
      screen.getByRole('button', { name: 'Não achamos esse animal ou o que foi anotado dele.' }),
    ).toBeDisabled();
  });
});

describe('PregnancyLossForm', () => {
  it('leaves the cow open', async () => {
    startAt(`/animals/${ANIMAL.estrela}`);
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('link', { name: 'Perdeu a cria' }));

    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(await screen.findByText('Vazia')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Inseminou' })).toBeInTheDocument();
  });
});
