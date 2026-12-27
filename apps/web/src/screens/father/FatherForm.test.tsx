import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { App } from '@/App';
import { ANIMAL } from '@/mock/sample-ids';
import { SampleHerd } from '@/mock/SampleHerd';

import { startAt } from '../../../test/start-at';

describe('FatherForm', () => {
  it('adds the father of an animal whose mother is known', async () => {
    startAt(`/animals/${ANIMAL.mimosa}?tab=family`);
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('link', { name: /Adicionar pai/ }));
    fireEvent.click(screen.getByRole('radio', { name: 'Radar' }));

    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(await screen.findByText('Pai anotado: Sêmen Radar')).toBeInTheDocument();
    expect(screen.getByText('Sêmen Radar')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Adicionar pai/ })).not.toBeInTheDocument();
  });

  it('asks which semen, without a "Não sei"', () => {
    startAt(`/animals/${ANIMAL.mimosa}/father`);

    render(<App />, { wrapper: SampleHerd });

    expect(
      screen.getByRole('group', { name: 'Escolha o sêmen usado na mãe, a Boneca.' }),
    ).toHaveTextContent('JaguarRadarApoloOutro');
    expect(screen.queryByRole('radio', { name: 'Não sei' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Escolha o sêmen' })).toBeDisabled();
  });

  it('gives the father to the twin too, without an insemination', async () => {
    startAt(`/animals/${ANIMAL.boneca}/calving`);
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    fireEvent.click(screen.getByRole('button', { name: /Nasceu mais um/ }));
    screen.getAllByRole('radio', { name: 'Macho' }).forEach((choice) => {
      fireEvent.click(choice);
    });
    screen.getAllByLabelText('Nome (se já tiver)').forEach((field, index) => {
      fireEvent.change(field, { target: { value: ['Sol', 'Trovão'][index] } });
    });
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    fireEvent.click(screen.getByRole('radio', { name: /Não sei/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar parto' }));
    fireEvent.click(await screen.findByRole('link', { name: /Sol/ }));
    fireEvent.click(screen.getByRole('link', { name: /Adicionar pai/ }));
    fireEvent.click(screen.getByRole('radio', { name: 'Apolo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    fireEvent.click(await screen.findByRole('link', { name: /Mãe/ }));
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Crias' }));

    fireEvent.click(screen.getByRole('link', { name: /cria.*Trovão/ }));

    expect(screen.getByText('Sêmen Apolo')).toBeInTheDocument();
  });

  it('gives the father to the twin too, when an insemination led to them', async () => {
    startAt(`/animals/${ANIMAL.estrela31}/calving`);
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    fireEvent.click(screen.getByRole('button', { name: /Nasceu mais um/ }));
    screen.getAllByRole('radio', { name: 'Macho' }).forEach((choice) => {
      fireEvent.click(choice);
    });
    screen.getAllByLabelText('Nome (se já tiver)').forEach((field, index) => {
      fireEvent.change(field, { target: { value: ['Sol', 'Trovão'][index] } });
    });
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    fireEvent.click(screen.getByRole('radio', { name: /Não sei/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar parto' }));
    fireEvent.click(await screen.findByRole('link', { name: /Sol/ }));
    fireEvent.click(screen.getByRole('link', { name: /Adicionar pai/ }));
    fireEvent.click(screen.getByRole('radio', { name: 'Apolo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    fireEvent.click(await screen.findByRole('link', { name: /Mãe/ }));
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Crias' }));

    fireEvent.click(screen.getByRole('link', { name: /cria.*Trovão/ }));

    expect(screen.getByText('Sêmen Apolo')).toBeInTheDocument();
  });
});
