import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';

import { App } from '@/App';
import { ANIMAL } from '@/mock/sample-ids';
import { SampleHerd } from '@/mock/SampleHerd';

import { startAt } from '../../../test/start-at';

const photo = new File(['cow'], 'cow.jpg', { type: 'image/jpeg' });

describe('PhotoForm', () => {
  beforeEach(() => {
    URL.createObjectURL = () => 'blob:cow';
    URL.revokeObjectURL = () => undefined;
  });

  it('offers the camera and the gallery, and waits for a photo', () => {
    startAt(`/animals/${ANIMAL.morena}/record/photo`);

    render(<App />, { wrapper: SampleHerd });

    expect(screen.getByLabelText('Tirar foto')).toHaveAttribute('capture', 'environment');
    expect(screen.getByLabelText('Da galeria')).not.toHaveAttribute('capture');
    expect(screen.getByRole('button', { name: 'Escolha a foto' })).toBeDisabled();
  });

  it('shows the photo before saving', async () => {
    startAt(`/animals/${ANIMAL.morena}/record/photo`);
    render(<App />, { wrapper: SampleHerd });

    fireEvent.change(screen.getByLabelText('Da galeria'), { target: { files: [photo] } });

    const preview = await screen.findByRole('img', { name: 'Foto escolhida' });
    expect(preview).toHaveAttribute('src', 'blob:cow');
    expect(screen.getByLabelText('Tirar outra')).toBeInTheDocument();
  });

  it('becomes the photo of the profile', async () => {
    startAt(`/animals/${ANIMAL.morena}`);
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('link', { name: 'Foto' }));
    fireEvent.change(screen.getByLabelText('Tirar foto'), { target: { files: [photo] } });

    fireEvent.click(await screen.findByRole('button', { name: 'Salvar' }));

    const cover = await screen.findByRole('img', { name: 'Foto de Morena' });
    expect(cover).toHaveAttribute('src', 'blob:cow');
  });

  it('goes together with an event', async () => {
    startAt(`/animals/${ANIMAL.estrela31}/record/pregnancy`);
    render(<App />, { wrapper: SampleHerd });
    fireEvent.change(screen.getByLabelText('Tirar foto'), { target: { files: [photo] } });

    fireEvent.click(await screen.findByRole('button', { name: 'Salvar' }));

    expect(await screen.findByText('Pegou')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Foto de Estrela' })).toHaveAttribute('src', 'blob:cow');
  });

  it.each([
    ['Tirar foto', 'today', '14/12/2026'],
    ['Da galeria', 'the day of the event', '13/12/2026'],
  ])('dates the photo of "%s" as of %s', async (source, _, date) => {
    startAt(`/animals/${ANIMAL.estrela31}?tab=history`);
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('link', { name: 'Ficou prenhe' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Ontem' }));
    fireEvent.change(screen.getByLabelText(source), { target: { files: [photo] } });

    fireEvent.click(await screen.findByRole('button', { name: 'Salvar' }));

    expect(
      await screen.findByRole('img', { name: `Foto de Estrela em ${date}` }),
    ).toBeInTheDocument();
  });
});
