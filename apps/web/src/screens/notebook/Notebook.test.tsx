import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { App } from '@/App';
import { ANIMAL } from '@/mock/sample-ids';

import { startAt } from '../../../test/start-at';

describe('NotebookMenu', () => {
  it('offers the old events of a cow', () => {
    startAt(`/animals/${ANIMAL.boneca}`);
    render(<App />);

    fireEvent.click(screen.getByRole('link', { name: 'Passar do caderno' }));

    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Inseminação',
      'Ficou prenhe',
      'Deu cria',
      'Desmamou',
    ]);
  });

  it('is not offered for a nursing calf', () => {
    startAt(`/animals/${ANIMAL.pintada}`);

    render(<App />);

    expect(screen.queryByRole('link', { name: /caderno/ })).not.toBeInTheDocument();
  });
});

describe('NotebookInsemination', () => {
  it('keeps the original date and the state of today', async () => {
    startAt(`/animals/${ANIMAL.estrela}`);
    render(<App />);
    fireEvent.click(screen.getByRole('link', { name: 'Do caderno' }));
    fireEvent.click(screen.getByRole('link', { name: 'Inseminação' }));
    fireEvent.change(screen.getByLabelText('Quando?'), { target: { value: '2025-06-10' } });
    fireEvent.click(screen.getByRole('radio', { name: 'Não sei' }));

    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(await screen.findByText(/1ª · 10\/06\/2025/)).toBeInTheDocument();
    expect(screen.getAllByText('Prenhe')).toHaveLength(2);
    expect(await screen.findByText('Anotado: inseminação em 10/06/2025')).toBeInTheDocument();
  });
});

describe('NotebookPregnancy', () => {
  it('asks for the insemination that nobody wrote down', async () => {
    startAt(`/animals/${ANIMAL.boneca}/notebook/pregnancy`);
    render(<App />);
    fireEvent.change(screen.getByLabelText('Quando?'), { target: { value: '2025-06-10' } });
    fireEvent.change(screen.getByLabelText('Quando foi inseminada?'), {
      target: { value: '2025-05-01' },
    });
    fireEvent.click(screen.getByRole('radio', { name: 'Radar' }));

    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(await screen.findByText('Sêmen Radar')).toBeInTheDocument();
    expect(screen.getByText('Pegou')).toBeInTheDocument();
  });

  it('refuses a pregnancy that is already there', () => {
    startAt(`/animals/${ANIMAL.estrela}/notebook/pregnancy`);
    render(<App />);

    fireEvent.change(screen.getByLabelText('Quando?'), { target: { value: '2026-04-20' } });

    expect(screen.getByRole('button', { name: 'Essa prenhez já foi anotada' })).toBeDisabled();
  });

  it('points to the insemination already written down', async () => {
    startAt(`/animals/${ANIMAL.estrela31}/notebook/pregnancy`);
    render(<App />);
    fireEvent.change(screen.getByLabelText('Quando?'), { target: { value: '2026-12-13' } });

    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(await screen.findByText('desde 13/12')).toBeInTheDocument();
  });
});

describe('NotebookCalving', () => {
  it('puts the calf that is still here in the herd, as an adult', async () => {
    startAt(`/animals/${ANIMAL.boneca}/notebook/calving`);
    render(<App />);
    fireEvent.change(screen.getByLabelText('Quando?'), { target: { value: '2020-05-10' } });
    fireEvent.click(screen.getByRole('radio', { name: 'Fêmea' }));
    fireEvent.change(screen.getByLabelText('Nome da cria'), { target: { value: 'Lua' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    fireEvent.mouseDown(await screen.findByRole('tab', { name: 'Crias' }));

    fireEvent.click(screen.getByRole('link', { name: /Lua/ }));

    expect(screen.getByText('Fêmea · Gir · 6 anos')).toBeInTheDocument();
    expect(screen.getByText('Vazia')).toBeInTheDocument();
  });

  it('does not ask about a calf that left', () => {
    startAt(`/animals/${ANIMAL.boneca}/notebook/calving`);
    render(<App />);

    fireEvent.click(screen.getByRole('radio', { name: 'Não, foi vendida ou morreu' }));

    expect(screen.queryByRole('group', { name: 'Nasceu fêmea ou macho?' })).not.toBeInTheDocument();
  });

  it('records the calving of a calf that left', async () => {
    startAt(`/animals/${ANIMAL.boneca}/notebook/calving`);
    render(<App />);
    fireEvent.change(screen.getByLabelText('Quando?'), { target: { value: '2020-05-10' } });
    fireEvent.click(screen.getByRole('radio', { name: 'Não, foi vendida ou morreu' }));

    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(await screen.findByRole('heading', { name: 'Boneca' })).toBeInTheDocument();
  });

  it('refuses a calving that is already there', () => {
    startAt(`/animals/${ANIMAL.mimosa}/notebook/calving`);
    render(<App />);
    fireEvent.click(screen.getByRole('radio', { name: 'Não, foi vendida ou morreu' }));

    fireEvent.change(screen.getByLabelText('Quando?'), { target: { value: '2026-01-20' } });

    expect(screen.getByRole('button', { name: 'Esse parto já foi anotado' })).toBeDisabled();
  });
});

describe('NotebookWeaning', () => {
  it('is no longer offered after the weaning was recorded', async () => {
    startAt(`/animals/${ANIMAL.boneca}/notebook/weaning`);
    render(<App />);
    fireEvent.change(screen.getByLabelText('Quando?'), { target: { value: '2015-03-10' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    fireEvent.click(await screen.findByRole('link', { name: 'Passar do caderno' }));

    expect(screen.queryByRole('link', { name: 'Desmamou' })).not.toBeInTheDocument();
  });
});
