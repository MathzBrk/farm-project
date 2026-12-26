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
