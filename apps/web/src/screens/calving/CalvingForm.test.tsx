import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { App } from '@/App';
import { ANIMAL } from '@/mock/sample-ids';

import { startAt } from '../../../test/start-at';

describe('CalvingForm', () => {
  it('asks two steps when the insemination tells the semen', () => {
    startAt(`/animals/${ANIMAL.estrela}`);
    render(<App />);
    fireEvent.click(screen.getByRole('link', { name: 'Registrar parto' }));

    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));

    expect(screen.getByRole('status')).toHaveTextContent('Passo 2 de 2');
    expect(screen.getByText('Sêmen Jaguar')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Escolha como é o bezerro' })).toBeDisabled();
  });

  it('asks the semen of a cow without an insemination', () => {
    startAt(`/animals/${ANIMAL.boneca}/calving`);
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Macho' }));
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    fireEvent.click(screen.getByRole('radio', { name: /Sêmen Radar/ }));

    fireEvent.click(screen.getByRole('button', { name: 'Salvar parto' }));

    expect(screen.getByRole('link', { name: /Filho da Boneca/ })).toBeInTheDocument();
    expect(screen.getByText('Sêmen Radar')).toBeInTheDocument();
  });

  it('records three calves at most, one of them stillborn', () => {
    startAt(`/animals/${ANIMAL.estrela}/calving`);
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    fireEvent.click(screen.getByRole('button', { name: /Nasceu mais um/ }));
    fireEvent.click(screen.getByRole('button', { name: /Nasceu mais um/ }));
    const first = within(screen.getByRole('region', { name: '1º bezerro' }));
    const second = within(screen.getByRole('region', { name: '2º bezerro' }));
    const third = within(screen.getByRole('region', { name: '3º bezerro' }));
    expect(screen.queryByRole('button', { name: /Nasceu mais um/ })).not.toBeInTheDocument();
    fireEvent.click(first.getByRole('radio', { name: 'Fêmea' }));
    fireEvent.change(first.getByLabelText('Nome (se já tiver)'), { target: { value: 'Lua' } });
    fireEvent.click(second.getByRole('radio', { name: 'Macho' }));
    fireEvent.change(second.getByLabelText('Nome (se já tiver)'), { target: { value: 'Sol' } });
    fireEvent.click(third.getByRole('radio', { name: 'Nasceu morto' }));

    fireEvent.click(screen.getByRole('button', { name: 'Salvar parto' }));

    expect(screen.getByRole('link', { name: /Lua/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Sol/ })).toBeInTheDocument();
  });

  it('accepts a calving with only a stillborn calf, which has no name and no photo', () => {
    startAt(`/animals/${ANIMAL.estrela}/calving`);
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Nasceu morto' }));
    expect(screen.queryByLabelText('Nome (se já tiver)')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Salvar parto' }));

    expect(screen.getByText('1 nasceu morto')).toBeInTheDocument();
  });

  it('takes back a calf added by mistake', () => {
    startAt(`/animals/${ANIMAL.estrela}/calving`);
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    fireEvent.click(screen.getByRole('button', { name: /Nasceu mais um/ }));

    fireEvent.click(screen.getByRole('button', { name: 'Tirar o 2º bezerro' }));

    expect(screen.getAllByRole('region', { name: /bezerro/i })).toHaveLength(1);
  });

  it('goes back one step and keeps the answers', () => {
    startAt(`/animals/${ANIMAL.boneca}/calving`);
    render(<App />);
    fireEvent.click(screen.getByRole('radio', { name: /Ontem/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));

    fireEvent.click(screen.getByRole('button', { name: 'Voltar' }));

    expect(screen.getByRole('radio', { name: /Ontem/ })).toBeChecked();
  });

  it('stops at the first step when the day has not come', () => {
    startAt(`/animals/${ANIMAL.boneca}/calving`);
    render(<App />);
    fireEvent.click(screen.getByRole('radio', { name: /Outro dia/ }));

    fireEvent.change(screen.getByLabelText('Quando nasceu? Data'), {
      target: { value: '2027-01-01' },
    });

    expect(screen.getByRole('button', { name: 'Esse dia ainda não chegou.' })).toBeDisabled();
  });
});
