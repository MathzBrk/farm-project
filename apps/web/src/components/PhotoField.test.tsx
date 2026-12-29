import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { App } from '@/App';
import { ANIMAL } from '@/mock/sample-ids';
import { SampleHerd } from '@/mock/SampleHerd';

import { startAt } from '../../test/start-at';

const photo = new File(['cow'], 'cow.jpg', { type: 'image/jpeg' });

describe('PhotoField', () => {
  let opening = Promise.withResolvers<undefined>();

  beforeEach(() => {
    opening = Promise.withResolvers();
    vi.spyOn(HTMLImageElement.prototype, 'decode').mockImplementation(() => opening.promise);
  });

  it('makes an event wait for its photo', () => {
    startAt(`/animals/${ANIMAL.estrela31}/record/pregnancy`);
    render(<App />, { wrapper: SampleHerd });

    fireEvent.change(screen.getByLabelText('Tirar foto'), { target: { files: [photo] } });

    expect(screen.getByRole('button', { name: 'Preparando a foto…' })).toBeDisabled();
    expect(screen.getByRole('radio', { name: 'Ontem' })).toBeDisabled();
    expect(screen.getByLabelText('Da galeria')).toBeDisabled();
  });

  it('makes a calving wait, also to go back', () => {
    startAt(`/animals/${ANIMAL.estrela}/calving`);
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));

    fireEvent.change(screen.getByLabelText('Tirar foto'), { target: { files: [photo] } });

    expect(screen.getByRole('button', { name: 'Preparando a foto…' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Voltar' })).toBeDisabled();
    expect(screen.getByLabelText('Nome (se já tiver)')).toBeDisabled();
  });

  it('makes a new animal wait, also to skip the photo', () => {
    startAt('/animals/new');
    render(<App />, { wrapper: SampleHerd });

    fireEvent.change(screen.getByLabelText('Tirar foto'), { target: { files: [photo] } });

    expect(screen.getByRole('button', { name: 'Preparando a foto…' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Pular, tiro depois' })).toBeDisabled();
  });

  it('frees the form when the photo is ready', async () => {
    startAt(`/animals/${ANIMAL.estrela31}/record/pregnancy`);
    render(<App />, { wrapper: SampleHerd });
    fireEvent.change(screen.getByLabelText('Tirar foto'), { target: { files: [photo] } });

    opening.resolve(undefined);

    expect(await screen.findByRole('img', { name: 'Foto escolhida' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Salvar' })).toBeEnabled();
  });

  it('asks for another photo when it cannot be opened, and keeps the answers', async () => {
    startAt(`/animals/${ANIMAL.estrela31}/record/pregnancy`);
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('radio', { name: 'Ontem' }));
    fireEvent.change(screen.getByLabelText('Tirar foto'), { target: { files: [photo] } });

    opening.reject(new Error('EncodingError'));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não deu para abrir essa foto. Escolha outra.',
    );
    expect(screen.getByRole('radio', { name: 'Ontem' })).toBeChecked();
    expect(screen.getByRole('button', { name: 'Salvar' })).toBeEnabled();
  });

  it('saves nothing when the form is closed meanwhile', async () => {
    startAt(`/animals/${ANIMAL.morena}/record/photo`);
    render(<App />, { wrapper: SampleHerd });
    const release = vi.spyOn(URL, 'revokeObjectURL');
    fireEvent.change(screen.getByLabelText('Tirar foto'), { target: { files: [photo] } });

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    opening.resolve(undefined);

    // Both sizes were made, so the photo is ready and has nowhere to go.
    await vi.waitFor(() => {
      expect(release).toHaveBeenCalledTimes(2);
    });
    expect(await screen.findByRole('img', { name: 'Sem foto ainda' })).toBeInTheDocument();
  });
});
