import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { App } from '@/App';
import { ANIMAL } from '@/mock/sample-ids';

import { startAt } from '../../../test/start-at';

describe('CycleTab', () => {
  it('shows where the cow is and each insemination with its result', () => {
    startAt(`/animals/${ANIMAL.estrela}`);

    render(<App />);

    expect(screen.getByText('2 vezes, última 05/03')).toBeInTheDocument();
    expect(screen.getByText('por volta de 15 de dez.')).toBeInTheDocument();
    expect(screen.getByText('2 inseminações, 1 pegou')).toBeInTheDocument();
    expect(screen.getByText('2ª · 05/03/2026 · por Junior')).toBeInTheDocument();
    expect(screen.getByText('Não pegou')).toBeInTheDocument();
  });

  it('says that nothing was written down', () => {
    startAt(`/animals/${ANIMAL.boneca}`);

    render(<App />);

    expect(screen.getByText('Nenhuma inseminação anotada.')).toBeInTheDocument();
  });

  it('has no current cycle for a cow that left', () => {
    startAt(`/animals/${ANIMAL.malhada}`);

    render(<App />);

    expect(screen.queryByRole('heading', { name: 'Agora' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Inseminações' })).toBeInTheDocument();
  });

  it.each([ANIMAL.fumaca, ANIMAL.pintada])('is not for a male nor a nursing calf', (animalId) => {
    startAt(`/animals/${animalId}`);

    render(<App />);

    expect(screen.queryByRole('tab', { name: 'Ciclo' })).not.toBeInTheDocument();
  });
});

describe('OffspringTab', () => {
  it('lists the calves of a cow, each opening its profile', () => {
    startAt(`/animals/${ANIMAL.mimosa}?tab=offspring`);

    render(<App />);

    expect(screen.getByText('2 crias')).toBeInTheDocument();
    expect(screen.getByText('2ª cria · 20/01/2026')).toBeInTheDocument();
    expect(screen.getByText('2 inseminações · anotado por Rosana')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Pintada/ })).toHaveAttribute(
      'href',
      `/animals/${ANIMAL.pintada}`,
    );
  });

  it('says that a cow has not calved yet', () => {
    startAt(`/animals/${ANIMAL.estrela}?tab=offspring`);

    render(<App />);

    expect(screen.getByText('Ainda não deu cria.')).toBeInTheDocument();
  });
});

describe('FamilyTab', () => {
  it('is the first tab of a male, with the mother and the semen', () => {
    startAt(`/animals/${ANIMAL.fumaca}`);

    render(<App />);

    expect(screen.getByRole('tab', { name: 'Família' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('link', { name: /Mimosa/ })).toBeInTheDocument();
    expect(screen.getByText('Sêmen Apolo')).toBeInTheDocument();
  });

  it('says when the father is not known', () => {
    startAt(`/animals/${ANIMAL.mimosa}?tab=family`);

    render(<App />);

    expect(screen.getByText('Não anotado')).toBeInTheDocument();
  });

  it('says that neither parent is known', () => {
    startAt(`/animals/${ANIMAL.boneca}?tab=family`);

    render(<App />);

    expect(screen.getByText('A mãe e o pai não foram anotados.')).toBeInTheDocument();
  });
});
