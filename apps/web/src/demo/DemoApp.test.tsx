import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { startAt } from '../../test/start-at';
import { DemoApp } from './DemoApp';

describe('DemoApp', () => {
  it('asks what to see first, and says that the farm is invented', () => {
    startAt('/');

    render(<DemoApp />);

    expect(
      screen.getByRole('heading', { name: 'O que você quer ver primeiro?' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Esta fazenda é de mentira/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Voltar' })).toHaveAttribute(
      'href',
      'https://app.cadernodocurral.com.br',
    );
  });

  it.each([
    ['A história da Estrela', 'Estrela'],
    ['Como se anota um parto', 'Parto da Estrela'],
    ['Quem vai parir logo', 'Vão parir'],
    ['Ir direto para o início', /Cida/],
  ])('"%s" opens its screen', (choice, title) => {
    startAt('/');
    render(<DemoApp />);

    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${choice}`) }));

    expect(screen.getByRole('heading', { level: 1, name: title })).toBeInTheDocument();
    expect(screen.getByText('Fazenda de demonstração')).toBeInTheDocument();
  });

  it('opens an address of the app without asking', () => {
    startAt('/animals');

    render(<DemoApp />);

    expect(screen.getByRole('heading', { level: 1, name: 'Animais' })).toBeInTheDocument();
  });

  it('starts over with the first herd', async () => {
    startAt('/settings/farm-name');
    render(<DemoApp />);
    fireEvent.change(screen.getByLabelText('Qual é o nome?'), { target: { value: 'Sítio Novo' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await screen.findByText('Salvo: nome da fazenda');

    fireEvent.click(screen.getByRole('button', { name: 'Recomeçar' }));

    fireEvent.click(screen.getByRole('button', { name: 'Ir direto para o início' }));
    expect(screen.getByText(/Fazenda Boa Vista/)).toBeInTheDocument();
    expect(screen.queryByText(/Sítio Novo/)).not.toBeInTheDocument();
  });

  it('names who took each photo', () => {
    startAt('/');

    render(<DemoApp />);

    expect(screen.getByRole('link', { name: 'Jrfurlan13 (CC BY-SA 4.0)' })).toHaveAttribute(
      'href',
      'https://commons.wikimedia.org/wiki/File:Mãe_e_Filha.jpg',
    );
  });
});
