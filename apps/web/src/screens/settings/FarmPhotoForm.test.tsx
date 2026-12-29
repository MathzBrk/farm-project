import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { App } from '@/App';
import { type Herd, HerdContext } from '@/herd/herd-context';
import { SampleHerd } from '@/mock/SampleHerd';

import { aHerd } from '../../../test/a-herd';
import { startAt } from '../../../test/start-at';

const photo = new File(['farm'], 'farm.jpg', { type: 'image/jpeg' });

/** A phone that answers the way the test wants. */
const phoneThat = (setFarmCover: Herd['setFarmCover']) =>
  function Wrapper({ children }: { readonly children: ReactNode }) {
    return <HerdContext value={aHerd({ setFarmCover })}>{children}</HerdContext>;
  };

const NO_SPACE = 'A foto não coube neste celular. Nada foi salvo ainda.';

describe('FarmPhotoForm', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('offers the camera and the gallery, and waits for a photo', () => {
    startAt('/settings/farm-photo');

    render(<App />, { wrapper: SampleHerd });

    expect(screen.getByRole('heading', { name: 'Foto da fazenda' })).toBeInTheDocument();
    expect(screen.getByLabelText('Tirar foto')).toHaveAttribute('capture', 'environment');
    expect(screen.getByLabelText('Da galeria')).not.toHaveAttribute('capture');
    expect(screen.getByRole('button', { name: 'Escolha a foto' })).toBeDisabled();
  });

  it('shows the photo before saving', async () => {
    startAt('/settings/farm-photo');
    render(<App />, { wrapper: SampleHerd });

    fireEvent.change(screen.getByLabelText('Da galeria'), { target: { files: [photo] } });

    expect(await screen.findByRole('img', { name: 'Foto escolhida' })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Salvar' })).toBeEnabled();
  });

  it('goes back to "Ajustes" after saving, with the new photo', async () => {
    startAt('/settings');
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:farm');
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('link', { name: 'Trocar foto da fazenda' }));
    fireEvent.change(screen.getByLabelText('Da galeria'), { target: { files: [photo] } });

    fireEvent.click(await screen.findByRole('button', { name: 'Salvar' }));

    expect(await screen.findByRole('heading', { name: 'Ajustes' })).toBeInTheDocument();
    expect(await screen.findByText('Salvo: foto da fazenda')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Foto da fazenda' })).toHaveAttribute(
      'src',
      'blob:farm',
    );
    expect(screen.getByText(/^2 anotações e 1 foto ainda não foram/)).toBeInTheDocument();
  });

  it('says that the photo does not fit, and has nothing to save without it', async () => {
    startAt('/settings/farm-photo');
    render(<App />, { wrapper: phoneThat(() => Promise.resolve('NO_SPACE_FOR_PHOTO')) });
    fireEvent.change(screen.getByLabelText('Da galeria'), { target: { files: [photo] } });

    fireEvent.click(await screen.findByRole('button', { name: 'Salvar' }));

    expect(await screen.findByText(NO_SPACE)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Salvar' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Salvar sem a foto' })).not.toBeInTheDocument();
  });

  it('takes the message away when another photo is chosen', async () => {
    startAt('/settings/farm-photo');
    render(<App />, { wrapper: phoneThat(() => Promise.resolve('NO_SPACE_FOR_PHOTO')) });
    fireEvent.change(screen.getByLabelText('Da galeria'), { target: { files: [photo] } });
    fireEvent.click(await screen.findByRole('button', { name: 'Salvar' }));
    await screen.findByText(NO_SPACE);

    fireEvent.change(screen.getByLabelText('Da galeria'), { target: { files: [photo] } });

    expect(await screen.findByRole('button', { name: 'Salvar' })).toBeEnabled();
    expect(screen.queryByText(NO_SPACE)).not.toBeInTheDocument();
  });

  it('stays with the photo when the phone cannot save', async () => {
    startAt('/settings/farm-photo');
    render(<App />, { wrapper: phoneThat(() => Promise.resolve('NOT_SAVED')) });
    fireEvent.change(screen.getByLabelText('Da galeria'), { target: { files: [photo] } });

    fireEvent.click(await screen.findByRole('button', { name: 'Salvar' }));

    expect(
      await screen.findByText('Não deu para salvar neste celular. Tente de novo.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Foto escolhida' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Salvar' })).toBeEnabled();
  });

  it('saves once when "Salvar" is tapped twice', async () => {
    const saved: string[] = [];
    startAt('/settings/farm-photo');
    render(<App />, {
      wrapper: phoneThat((photoId) => {
        saved.push(photoId);
        return new Promise(() => undefined);
      }),
    });
    fireEvent.change(screen.getByLabelText('Da galeria'), { target: { files: [photo] } });
    const button = await screen.findByRole('button', { name: 'Salvar' });
    fireEvent.click(button);

    fireEvent.click(button);

    expect(saved).toHaveLength(1);
  });

  it('saves nothing when it is closed', async () => {
    const saved: string[] = [];
    startAt('/settings');
    render(<App />, {
      wrapper: phoneThat((photoId) => {
        saved.push(photoId);
        return Promise.resolve(null);
      }),
    });
    fireEvent.click(screen.getByRole('link', { name: 'Trocar foto da fazenda' }));
    fireEvent.change(screen.getByLabelText('Da galeria'), { target: { files: [photo] } });
    await screen.findByRole('button', { name: 'Salvar' });

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(await screen.findByRole('heading', { name: 'Ajustes' })).toBeInTheDocument();
    expect(saved).toEqual([]);
  });

  it('does not take back one more screen who left with the button of the phone', async () => {
    const saving = Promise.withResolvers<null>();
    startAt('/');
    render(<App />, { wrapper: phoneThat(() => saving.promise) });
    fireEvent.click(screen.getByRole('link', { name: 'Ajustes' }));
    fireEvent.click(screen.getByRole('link', { name: 'Trocar foto da fazenda' }));
    fireEvent.change(screen.getByLabelText('Da galeria'), { target: { files: [photo] } });
    fireEvent.click(await screen.findByRole('button', { name: 'Salvar' }));
    window.history.back();
    await screen.findByRole('heading', { name: 'Ajustes' });
    const go = vi.spyOn(window.history, 'go');

    await act(async () => {
      saving.resolve(null);
      await saving.promise;
    });

    expect(await screen.findByText('Salvo: foto da fazenda')).toBeInTheDocument();
    expect(go).not.toHaveBeenCalled();
    expect(window.location.pathname).toBe('/settings');
  });

  it('tells who already left that the photo did not fit', async () => {
    const saving = Promise.withResolvers<'NO_SPACE_FOR_PHOTO'>();
    startAt('/settings');
    render(<App />, { wrapper: phoneThat(() => saving.promise) });
    fireEvent.click(screen.getByRole('link', { name: 'Trocar foto da fazenda' }));
    fireEvent.change(screen.getByLabelText('Da galeria'), { target: { files: [photo] } });
    fireEvent.click(await screen.findByRole('button', { name: 'Salvar' }));
    window.history.back();
    await waitFor(() => {
      expect(window.location.pathname).toBe('/settings');
    });

    saving.resolve('NO_SPACE_FOR_PHOTO');

    expect(
      await screen.findByText('A foto não coube neste celular. Nada foi salvo.'),
    ).toBeInTheDocument();
  });
});
