import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';

import { App } from '@/App';
import { ANIMAL } from '@/mock/sample-ids';
import { SampleHerd } from '@/mock/SampleHerd';

import { startAt } from '../../../test/start-at';

describe('CalvingForm', () => {
  beforeEach(() => {
    URL.createObjectURL = () => 'blob:calf';
    URL.revokeObjectURL = () => undefined;
  });

  it('asks two steps when the insemination tells the semen', () => {
    startAt(`/animals/${ANIMAL.estrela}`);
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('link', { name: 'Registrar parto' }));

    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));

    expect(screen.getByRole('status')).toHaveTextContent('Passo 2 de 2');
    expect(screen.getByText('Sêmen Jaguar')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Escolha como é o bezerro' })).toBeDisabled();
  });

  it('asks the semen of a cow without an insemination', async () => {
    startAt(`/animals/${ANIMAL.boneca}/calving`);
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Macho' }));
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    fireEvent.click(screen.getByRole('radio', { name: /Sêmen Radar/ }));

    fireEvent.click(screen.getByRole('button', { name: 'Salvar parto' }));

    expect(await screen.findByRole('link', { name: /Filho da Boneca/ })).toBeInTheDocument();
    expect(screen.getByText('Sêmen Radar')).toBeInTheDocument();
  });

  it('offers three calves at most', () => {
    startAt(`/animals/${ANIMAL.estrela}/calving`);
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    fireEvent.click(screen.getByRole('button', { name: /Nasceu mais um/ }));

    fireEvent.click(screen.getByRole('button', { name: /Nasceu mais um/ }));

    expect(screen.queryByRole('button', { name: /Nasceu mais um/ })).not.toBeInTheDocument();
  });

  it('records three calves, one of them stillborn', async () => {
    startAt(`/animals/${ANIMAL.estrela}/calving`);
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    fireEvent.click(screen.getByRole('button', { name: /Nasceu mais um/ }));
    fireEvent.click(screen.getByRole('button', { name: /Nasceu mais um/ }));
    const first = within(screen.getByRole('region', { name: '1º bezerro' }));
    const second = within(screen.getByRole('region', { name: '2º bezerro' }));
    const third = within(screen.getByRole('region', { name: '3º bezerro' }));
    fireEvent.click(first.getByRole('radio', { name: 'Fêmea' }));
    fireEvent.change(first.getByLabelText('Nome (se já tiver)'), { target: { value: 'Lua' } });
    fireEvent.click(second.getByRole('radio', { name: 'Macho' }));
    fireEvent.change(second.getByLabelText('Nome (se já tiver)'), { target: { value: 'Sol' } });
    fireEvent.click(third.getByRole('radio', { name: 'Nasceu morto' }));

    fireEvent.click(screen.getByRole('button', { name: 'Salvar parto' }));

    expect(await screen.findByRole('link', { name: /Lua/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Sol/ })).toBeInTheDocument();
  });

  it('asks no name and no photo of a stillborn calf', () => {
    startAt(`/animals/${ANIMAL.estrela}/calving`);
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));

    fireEvent.click(screen.getByRole('radio', { name: 'Nasceu morto' }));

    expect(screen.queryByLabelText('Nome (se já tiver)')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Tirar foto')).not.toBeInTheDocument();
  });

  it('does not ask the semen when no calf lived and there is no insemination', () => {
    startAt(`/animals/${ANIMAL.boneca}/calving`);
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));

    fireEvent.click(screen.getByRole('radio', { name: 'Nasceu morto' }));

    expect(screen.getByRole('button', { name: 'Salvar parto' })).toBeEnabled();
  });

  it('waits for an answer about the semen, so a double tap does not skip it', () => {
    startAt(`/animals/${ANIMAL.boneca}/calving`);
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Macho' }));

    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));

    expect(screen.getByRole('button', { name: 'Escolha o sêmen' })).toBeDisabled();
  });

  it('goes on after going back with a photo and no sex', async () => {
    startAt(`/animals/${ANIMAL.boneca}/calving`);
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    fireEvent.change(screen.getByLabelText('Tirar foto'), {
      target: { files: [new File(['calf'], 'calf.jpg', { type: 'image/jpeg' })] },
    });
    await screen.findByRole('img', { name: 'Foto escolhida' });

    fireEvent.click(screen.getByRole('button', { name: 'Voltar' }));

    expect(screen.getByRole('button', { name: 'Continuar' })).toBeEnabled();
  });

  it('refuses a second calving on the same day', () => {
    startAt(`/animals/${ANIMAL.mimosa}/calving`);
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('radio', { name: /Outro dia/ }));

    fireEvent.change(screen.getByLabelText('Quando nasceu? Data'), {
      target: { value: '2026-01-20' },
    });

    expect(screen.getByRole('button', { name: 'Esse parto já foi anotado' })).toBeDisabled();
  });

  it('accepts a calving with only a stillborn calf', async () => {
    startAt(`/animals/${ANIMAL.estrela}/calving`);
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Nasceu morto' }));

    fireEvent.click(screen.getByRole('button', { name: 'Salvar parto' }));

    expect(await screen.findByText('1 nasceu morto')).toBeInTheDocument();
  });

  it('takes back a calf added by mistake', () => {
    startAt(`/animals/${ANIMAL.estrela}/calving`);
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    fireEvent.click(screen.getByRole('button', { name: /Nasceu mais um/ }));

    fireEvent.click(screen.getByRole('button', { name: 'Tirar o 2º bezerro' }));

    expect(screen.getAllByRole('region', { name: /bezerro/i })).toHaveLength(1);
  });

  it('goes back one step and keeps the answers', () => {
    startAt(`/animals/${ANIMAL.boneca}/calving`);
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('radio', { name: /Ontem/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));

    fireEvent.click(screen.getByRole('button', { name: 'Voltar' }));

    expect(screen.getByRole('radio', { name: /Ontem/ })).toBeChecked();
  });

  it('stops at the first step when the day has not come', () => {
    startAt(`/animals/${ANIMAL.boneca}/calving`);
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('radio', { name: /Outro dia/ }));

    fireEvent.change(screen.getByLabelText('Quando nasceu? Data'), {
      target: { value: '2027-01-01' },
    });

    expect(screen.getByRole('button', { name: 'Esse dia ainda não chegou.' })).toBeDisabled();
  });
});
