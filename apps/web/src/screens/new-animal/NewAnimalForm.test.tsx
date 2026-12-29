import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';

import { App } from '@/App';
import { ANIMAL } from '@/mock/sample-ids';
import { SampleHerd } from '@/mock/SampleHerd';

import { startAt } from '../../../test/start-at';

const goOn = 'Continuar';

describe('NewAnimalForm', () => {
  beforeEach(() => {
    URL.createObjectURL = () => 'blob:new';
    URL.revokeObjectURL = () => undefined;
  });

  it('has four steps, and the first is the photo', () => {
    startAt('/animals/new');

    render(<App />, { wrapper: SampleHerd });

    expect(screen.getByText('Passo 1 de 4')).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Tire uma foto' })).toBeInTheDocument();
  });

  it('starts from the home screen and can skip the photo', () => {
    startAt('/');
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('link', { name: 'Novo animal' }));

    fireEvent.click(screen.getByRole('button', { name: 'Pular, tiro depois' }));

    expect(screen.getByRole('heading', { name: 'Nome e número' })).toBeInTheDocument();
  });

  it('blocks a tag in use, however it is written, and shows its animal', () => {
    startAt('/animals/new');
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('button', { name: goOn }));

    fireEvent.change(screen.getByLabelText('Número do brinco'), { target: { value: '31' } });

    expect(screen.getByText('Esse número já é da Estrela. Confira o brinco.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Troque o número' })).toBeDisabled();
  });

  it('accepts the tag of an animal that left', () => {
    startAt('/animals/new');
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('button', { name: goOn }));

    fireEvent.change(screen.getByLabelText('Número do brinco'), { target: { value: '027' } });

    expect(screen.getByRole('button', { name: goOn })).toBeEnabled();
  });

  it('only warns about a repeated name', () => {
    startAt('/animals/new');
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('button', { name: goOn }));

    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'mimosa ' } });

    expect(
      screen.getByText('Já tem uma Mimosa (nº 012). Tudo bem, o número ajuda a separar.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: goOn })).toBeEnabled();
  });

  it('registers an animal that was already here, with only its sex', async () => {
    startAt('/animals/new');
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('button', { name: goOn }));
    fireEvent.click(screen.getByRole('button', { name: goOn }));
    fireEvent.click(screen.getByRole('radio', { name: 'Macho' }));
    fireEvent.click(screen.getByRole('button', { name: goOn }));
    fireEvent.click(screen.getByRole('radio', { name: /Já estava aqui/ }));

    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(await screen.findByRole('heading', { name: 'Macho sem nome' })).toBeInTheDocument();
    expect(await screen.findByText('Cadastrado: animal sem nome')).toBeInTheDocument();
  });

  it('puts a calf born here in the history of its mother', async () => {
    startAt('/animals/new');
    render(<App />, { wrapper: SampleHerd });
    fireEvent.change(screen.getByLabelText('Da galeria'), {
      target: { files: [new File(['calf'], 'calf.jpg', { type: 'image/jpeg' })] },
    });
    fireEvent.click(await screen.findByRole('button', { name: goOn }));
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

    expect(await screen.findByRole('img', { name: 'Foto de Lua' })).toHaveAttribute(
      'src',
      'blob:new',
    );
    expect(screen.getByText('Fêmea · Jersey · menos de 1 mês')).toBeInTheDocument();
    expect(screen.getByText('Mamando')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Mãe Boneca' })).toHaveAttribute(
      'href',
      `/animals/${ANIMAL.boneca}`,
    );
  });

  it('takes "Não sei" for the mother, and shows a cow born years ago as an adult', async () => {
    startAt('/animals/new');
    render(<App />, { wrapper: SampleHerd });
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

    expect(await screen.findByText('Fêmea · 5 anos')).toBeInTheDocument();
    expect(screen.getByText('Vazia')).toBeInTheDocument();
  });

  it('does not skip a step on a double tap', () => {
    startAt('/animals/new');
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('button', { name: goOn }), { detail: 1 });

    fireEvent.click(screen.getByRole('button', { name: goOn }), { detail: 2 });

    expect(screen.getByRole('heading', { name: 'Nome e número' })).toBeInTheDocument();
  });

  it('keeps the answers of a step when going back to it', () => {
    startAt('/animals/new');
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('button', { name: goOn }));
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Lua' } });
    fireEvent.click(screen.getByRole('button', { name: goOn }));

    fireEvent.click(screen.getByRole('button', { name: 'Voltar' }));

    expect(screen.getByLabelText('Nome')).toHaveValue('Lua');
  });

  it('offers a mother that already left, after the others', () => {
    startAt('/animals/new');
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('button', { name: goOn }));
    fireEvent.click(screen.getByRole('button', { name: goOn }));
    fireEvent.click(screen.getByRole('radio', { name: 'Fêmea' }));
    fireEvent.click(screen.getByRole('button', { name: goOn }));

    fireEvent.click(screen.getByRole('radio', { name: /Nasceu aqui/ }));

    const mothers = within(screen.getByRole('group', { name: 'Quem é a mãe?' }));
    const [left, unknown] = mothers.getAllByRole('radio').slice(-2);
    expect(left).toHaveAccessibleName(/Malhada.*Vendida/);
    expect(unknown).toHaveAccessibleName(/Não sei/);
  });

  it('asks how the animal came to be here before saving', () => {
    startAt('/animals/new');
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('button', { name: goOn }));
    fireEvent.click(screen.getByRole('button', { name: goOn }));
    fireEvent.click(screen.getByRole('radio', { name: 'Fêmea' }));

    fireEvent.click(screen.getByRole('button', { name: goOn }));

    expect(screen.getByRole('button', { name: 'Escolha como chegou' })).toBeDisabled();
  });

  it('asks the mother of an animal born here', () => {
    startAt('/animals/new');
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('button', { name: goOn }));
    fireEvent.click(screen.getByRole('button', { name: goOn }));
    fireEvent.click(screen.getByRole('radio', { name: 'Fêmea' }));
    fireEvent.click(screen.getByRole('button', { name: goOn }));

    fireEvent.click(screen.getByRole('radio', { name: /Nasceu aqui/ }));

    expect(screen.getByRole('button', { name: 'Escolha a mãe' })).toBeDisabled();
  });
});
