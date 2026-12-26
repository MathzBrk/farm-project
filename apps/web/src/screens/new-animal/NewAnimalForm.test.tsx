import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';

import { App } from '@/App';
import { ANIMAL } from '@/mock/sample-ids';

import { startAt } from '../../../test/start-at';

const goOn = 'Continuar';

describe('NewAnimalForm', () => {
  beforeEach(() => {
    URL.createObjectURL = () => 'blob:new';
    URL.revokeObjectURL = () => undefined;
  });

  it('starts from the home screen and can skip the photo', () => {
    startAt('/');
    render(<App />);
    fireEvent.click(screen.getByRole('link', { name: 'Novo animal' }));

    fireEvent.click(screen.getByRole('button', { name: 'Pular, tiro depois' }));

    expect(screen.getByRole('heading', { name: 'Nome e número' })).toBeInTheDocument();
  });

  it('blocks a tag in use, however it is written, and shows its animal', () => {
    startAt('/animals/new');
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: goOn }));

    fireEvent.change(screen.getByLabelText('Número do brinco'), { target: { value: '31' } });

    expect(screen.getByText('Esse número já é da Estrela. Confira o brinco.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Troque o número' })).toBeDisabled();
  });

  it('accepts the tag of an animal that left', () => {
    startAt('/animals/new');
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: goOn }));

    fireEvent.change(screen.getByLabelText('Número do brinco'), { target: { value: '027' } });

    expect(screen.getByRole('button', { name: goOn })).toBeEnabled();
  });

  it('only warns about a repeated name', () => {
    startAt('/animals/new');
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: goOn }));

    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'mimosa ' } });

    expect(
      screen.getByText('Já tem uma Mimosa (nº 012). Tudo bem, o número ajuda a separar.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: goOn })).toBeEnabled();
  });

  it('registers an animal that was already here, with only its sex', async () => {
    startAt('/animals/new');
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: goOn }));
    fireEvent.click(screen.getByRole('button', { name: goOn }));
    fireEvent.click(screen.getByRole('radio', { name: 'Macho' }));
    fireEvent.click(screen.getByRole('button', { name: goOn }));
    fireEvent.click(screen.getByRole('radio', { name: /Já estava aqui/ }));

    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(screen.getByRole('heading', { name: 'Macho sem nome' })).toBeInTheDocument();
    expect(await screen.findByText('Cadastrado: animal sem nome')).toBeInTheDocument();
  });

  it('puts a calf born here in the history of its mother', () => {
    startAt('/animals/new');
    render(<App />);
    fireEvent.change(screen.getByLabelText('Da galeria'), {
      target: { files: [new File(['calf'], 'calf.jpg', { type: 'image/jpeg' })] },
    });
    fireEvent.click(screen.getByRole('button', { name: goOn }));
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Lua' } });
    fireEvent.click(screen.getByRole('button', { name: goOn }));
    fireEvent.click(screen.getByRole('radio', { name: 'Fêmea' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Outra' }));
    fireEvent.change(screen.getByLabelText('Qual raça?'), { target: { value: 'Jersey' } });
    fireEvent.click(screen.getByRole('button', { name: goOn }));
    fireEvent.click(screen.getByRole('radio', { name: /Nasceu aqui/ }));
    fireEvent.click(screen.getByRole('radio', { name: /Boneca/ }));
    fireEvent.click(screen.getByRole('radio', { name: 'Hoje' }));

    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(screen.getByRole('img', { name: 'Foto de Lua' })).toHaveAttribute('src', 'blob:new');
    expect(screen.getByText('Fêmea · Jersey · menos de 1 mês')).toBeInTheDocument();
    expect(screen.getByText('Mamando')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Mãe Boneca' })).toHaveAttribute(
      'href',
      `/animals/${ANIMAL.boneca}`,
    );
  });

  it('takes "Não sei" for the mother, and shows a cow born years ago as an adult', () => {
    startAt('/animals/new');
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: goOn }));
    fireEvent.click(screen.getByRole('button', { name: goOn }));
    fireEvent.click(screen.getByRole('radio', { name: 'Fêmea' }));
    fireEvent.click(screen.getByRole('button', { name: goOn }));
    fireEvent.click(screen.getByRole('radio', { name: /Nasceu aqui/ }));
    fireEvent.click(screen.getByRole('radio', { name: /Não sei/ }));
    fireEvent.change(screen.getByLabelText('Quando nasceu? Data'), {
      target: { value: '2021-12-01' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(screen.getByText('Fêmea · 5 anos')).toBeInTheDocument();
    expect(screen.getByText('Vazia')).toBeInTheDocument();
  });

  it('says each answer that is missing in the last step', () => {
    startAt('/animals/new');
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: goOn }));
    fireEvent.click(screen.getByRole('button', { name: goOn }));
    fireEvent.click(screen.getByRole('radio', { name: 'Fêmea' }));
    fireEvent.click(screen.getByRole('button', { name: goOn }));
    expect(screen.getByRole('button', { name: 'Escolha como chegou' })).toBeDisabled();

    fireEvent.click(screen.getByRole('radio', { name: /Nasceu aqui/ }));

    expect(screen.getByRole('button', { name: 'Escolha a mãe' })).toBeDisabled();
  });
});
