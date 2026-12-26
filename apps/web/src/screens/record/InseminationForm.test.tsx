import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { App } from '@/App';
import { ANIMAL } from '@/mock/sample-ids';

import { startAt } from '../../../test/start-at';

describe('InseminationForm', () => {
  it('saves today with the semen used last, and goes back to the profile', async () => {
    startAt(`/animals/${ANIMAL.boneca}`);
    render(<App />);
    fireEvent.click(screen.getByRole('link', { name: 'Inseminou' }));

    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(await screen.findByRole('heading', { name: 'Boneca' })).toBeInTheDocument();
    expect(screen.getByText('Sêmen Jaguar')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Inseminou de novo' })).toBeInTheDocument();
  });

  it('offers the names already used, another one and "Não sei"', () => {
    startAt(`/animals/${ANIMAL.boneca}/record/insemination`);

    render(<App />);

    const semen = screen.getByRole('group', { name: 'Qual sêmen?' });
    expect(semen).toHaveTextContent('JaguarRadarApoloOutroNão sei');
  });

  it('says which answer is missing', () => {
    startAt(`/animals/${ANIMAL.boneca}/record/insemination`);
    render(<App />);

    fireEvent.click(screen.getByRole('radio', { name: 'Outro' }));

    expect(screen.getByRole('button', { name: 'Escolha o sêmen' })).toBeDisabled();
  });

  it('accepts another name, and confirms with a message', async () => {
    startAt(`/animals/${ANIMAL.boneca}/record/insemination`);
    render(<App />);
    fireEvent.click(screen.getByRole('radio', { name: 'Outro' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Nome do sêmen' }), {
      target: { value: 'Trovão' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(screen.getByText('Sêmen Trovão')).toBeInTheDocument();
    expect(screen.getAllByText('Inseminada')).toHaveLength(2);
    expect(await screen.findByText('Salvo: inseminação')).toBeInTheDocument();
  });

  it.each([
    ['', 'Escolha o dia'],
    ['2026-12-15', 'Esse dia ainda não chegou.'],
    ['2013-01-01', 'Esse dia não combina com o que já foi anotado.'],
  ])('refuses the day "%s" before the tap', (date, problem) => {
    startAt(`/animals/${ANIMAL.boneca}/record/insemination`);
    render(<App />);
    fireEvent.click(screen.getByRole('radio', { name: 'Outro dia' }));

    fireEvent.change(screen.getByLabelText('Quando? Data'), { target: { value: date } });

    expect(screen.getByRole('button', { name: problem })).toBeDisabled();
  });

  it('leaves without saving', () => {
    startAt(`/animals/${ANIMAL.boneca}/record/insemination`);
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(screen.getByText('Nenhuma inseminação anotada.')).toBeInTheDocument();
  });

  it('says that the animal does not exist', () => {
    startAt('/animals/ninguem/record/insemination');

    render(<App />);

    expect(screen.getByRole('heading', { name: 'Não achamos este animal.' })).toBeInTheDocument();
  });
});
