import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { App } from '@/App';
import { ANIMAL } from '@/mock/sample-ids';
import { SampleHerd } from '@/mock/SampleHerd';

import { startAt } from '../../../../test/start-at';

describe('CalvingDoneScreen', () => {
  it('shows the parents', () => {
    startAt(`/animals/${ANIMAL.estrela}/calving`);
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Macho' }));

    fireEvent.click(screen.getByRole('button', { name: 'Salvar parto' }));

    expect(screen.getByRole('heading', { name: 'Nasceu um bezerro!' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Mãe Estrela' })).toBeInTheDocument();
    expect(screen.getByText('Sêmen Jaguar')).toBeInTheDocument();
  });

  it('opens the profile of the calf', () => {
    startAt(`/animals/${ANIMAL.estrela}/calving`);
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Fêmea' }));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar parto' }));

    fireEvent.click(screen.getByRole('link', { name: /Filha da Estrela/ }));

    expect(screen.getByRole('heading', { name: 'Filha da Estrela' })).toBeInTheDocument();
    expect(screen.getByText('Mamando')).toBeInTheDocument();
  });

  it('counts twins', () => {
    startAt(`/animals/${ANIMAL.estrela}/calving`);
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    fireEvent.click(screen.getByRole('button', { name: /Nasceu mais um/ }));
    screen.getAllByRole('radio', { name: 'Macho' }).forEach((choice) => {
      fireEvent.click(choice);
    });

    fireEvent.click(screen.getByRole('button', { name: 'Salvar parto' }));

    expect(screen.getByRole('heading', { name: 'Nasceram 2 bezerros!' })).toBeInTheDocument();
  });

  it('does not celebrate when no calf lived', () => {
    startAt(`/animals/${ANIMAL.estrela}/calving`);
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Nasceu morto' }));

    fireEvent.click(screen.getByRole('button', { name: 'Salvar parto' }));

    expect(screen.getByRole('heading', { name: 'Parto anotado' })).toBeInTheDocument();
    expect(screen.getByText('1 nasceu morto')).toBeInTheDocument();
  });

  it('says that a calving does not exist', () => {
    startAt(`/animals/${ANIMAL.estrela}/calving/nenhum`);

    render(<App />, { wrapper: SampleHerd });

    expect(screen.getByRole('heading', { name: 'Não achamos este parto.' })).toBeInTheDocument();
  });
});
