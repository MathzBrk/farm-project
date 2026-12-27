import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { App } from '@/App';
import { ANIMAL } from '@/mock/sample-ids';
import { SampleHerd } from '@/mock/SampleHerd';

import { startAt } from '../../../test/start-at';

describe('InseminationForm', () => {
  it('saves today with the semen used last, and goes back to the profile', async () => {
    startAt(`/animals/${ANIMAL.boneca}`);
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('link', { name: 'Inseminou' }));

    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(await screen.findByRole('heading', { name: 'Boneca' })).toBeInTheDocument();
    expect(screen.getByText('Sêmen Jaguar')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Inseminou de novo' })).toBeInTheDocument();
  });

  it('offers the names already used, another one and "Não sei"', () => {
    startAt(`/animals/${ANIMAL.boneca}/record/insemination`);

    render(<App />, { wrapper: SampleHerd });

    const semen = screen.getByRole('group', { name: 'Qual sêmen?' });
    expect(semen).toHaveTextContent('JaguarRadarApoloOutroNão sei');
  });

  it('says which answer is missing', () => {
    startAt(`/animals/${ANIMAL.boneca}/record/insemination`);
    render(<App />, { wrapper: SampleHerd });

    fireEvent.click(screen.getByRole('radio', { name: 'Outro' }));

    expect(screen.getByRole('button', { name: 'Escolha o sêmen' })).toBeDisabled();
  });

  it('does not take spaces as a name', () => {
    startAt(`/animals/${ANIMAL.boneca}/record/insemination`);
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('radio', { name: 'Outro' }));

    fireEvent.change(screen.getByRole('textbox', { name: 'Nome do sêmen' }), {
      target: { value: '  ' },
    });

    expect(screen.getByRole('button', { name: 'Escolha o sêmen' })).toBeDisabled();
  });

  it('records once when the button is tapped twice', async () => {
    startAt(`/animals/${ANIMAL.boneca}`);
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('link', { name: 'Inseminou' }));
    const save = screen.getByRole('button', { name: 'Salvar' });
    fireEvent.click(save);

    fireEvent.click(save);

    expect(await screen.findByRole('heading', { name: 'Boneca' })).toBeInTheDocument();
    expect(screen.getAllByText('Sêmen Jaguar')).toHaveLength(1);
  });

  it('accepts another name, and confirms with a message', async () => {
    startAt(`/animals/${ANIMAL.boneca}/record/insemination`);
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('radio', { name: 'Outro' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Nome do sêmen' }), {
      target: { value: 'Trovão' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(await screen.findByText('Sêmen Trovão')).toBeInTheDocument();
    expect(screen.getAllByText('Inseminada')).toHaveLength(2);
    expect(await screen.findByText('Salvo: inseminação')).toBeInTheDocument();
  });

  it.each([
    ['', 'Escolha o dia'],
    ['2026-12-15', 'Esse dia ainda não chegou.'],
    ['0026-12-01', 'Confira o ano dessa data'],
    ['2013-01-01', 'Esse dia não combina com o que já foi anotado.'],
  ])('refuses the day "%s" before the tap', (date, problem) => {
    startAt(`/animals/${ANIMAL.boneca}/record/insemination`);
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('radio', { name: 'Outro dia' }));

    fireEvent.change(screen.getByLabelText('Quando? Data'), { target: { value: date } });

    expect(screen.getByRole('button', { name: problem })).toBeDisabled();
  });

  it('leaves without saving', () => {
    startAt(`/animals/${ANIMAL.boneca}/record/insemination`);
    render(<App />, { wrapper: SampleHerd });

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(screen.getByText('Nenhuma inseminação anotada.')).toBeInTheDocument();
  });

  it('says that the animal does not exist', () => {
    startAt('/animals/ninguem/record/insemination');

    render(<App />, { wrapper: SampleHerd });

    expect(screen.getByRole('heading', { name: 'Não achamos este animal.' })).toBeInTheDocument();
  });
});

describe('ExistingPregnancyForm', () => {
  it('asks first when she was inseminated', () => {
    startAt(`/animals/${ANIMAL.boneca}/record/existing-pregnancy`);

    render(<App />, { wrapper: SampleHerd });

    expect(screen.getByRole('button', { name: 'Escolha o dia da inseminação' })).toBeDisabled();
  });

  it('records the insemination and the pregnancy', async () => {
    startAt(`/animals/${ANIMAL.boneca}`);
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('link', { name: 'Já está prenhe' }));
    fireEvent.change(screen.getByLabelText('Quando foi inseminada? Data'), {
      target: { value: '2026-10-01' },
    });
    fireEvent.click(screen.getByRole('radio', { name: 'Não sei' }));

    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(await screen.findByText('em 01/10/2026')).toBeInTheDocument();
    expect(screen.getByText('desde 14/12')).toBeInTheDocument();
    expect(screen.getByText('Pegou')).toBeInTheDocument();
  });

  it('refuses a pregnancy that ended in a calving already recorded', () => {
    startAt(`/animals/${ANIMAL.boneca}/record/existing-pregnancy`);
    render(<App />, { wrapper: SampleHerd });

    fireEvent.change(screen.getByLabelText('Quando foi inseminada? Data'), {
      target: { value: '2024-05-01' },
    });

    expect(
      screen.getByRole('button', { name: 'Ela já pariu ou perdeu a cria depois desse dia' }),
    ).toBeDisabled();
  });

  it('records neither when the pregnancy is before the insemination', () => {
    startAt(`/animals/${ANIMAL.boneca}/record/existing-pregnancy`);
    render(<App />, { wrapper: SampleHerd });
    fireEvent.change(screen.getByLabelText('Quando foi inseminada? Data'), {
      target: { value: '2026-12-14' },
    });
    fireEvent.click(screen.getByRole('radio', { name: 'Radar' }));
    const noticed = screen.getByRole('group', { name: 'Quando viu que está prenhe?' });

    fireEvent.click(within(noticed).getByRole('radio', { name: 'Ontem' }));

    expect(
      screen.getByRole('button', { name: 'Esse dia não combina com o que já foi anotado.' }),
    ).toBeDisabled();
  });
});
