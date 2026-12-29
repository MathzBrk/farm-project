import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { App } from '@/App';
import { ANIMAL, photoId } from '@/mock/sample-ids';
import { SampleHerd } from '@/mock/SampleHerd';

import { startAt } from '../../../test/start-at';

/** Estrela has two photos, and the first one of the sample is the older. */
const OLDER = photoId(0);

describe('PhotoScreen', () => {
  it('shows the photo with its date and who registered it', async () => {
    startAt(`/animals/${ANIMAL.estrela}/photos/${OLDER}`);

    render(<App />, { wrapper: SampleHerd });

    expect(await screen.findByRole('heading', { name: '08/09/2024' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Foto de Estrela em 08/09/2024' })).toBeInTheDocument();
    expect(screen.getByText(/^registrado por /)).toBeInTheDocument();
  });

  it('opens from the photo of the profile', async () => {
    startAt(`/animals/${ANIMAL.estrela}`);
    render(<App />, { wrapper: SampleHerd });

    fireEvent.click(screen.getByRole('link', { name: 'Foto de Estrela' }));

    expect(await screen.findByRole('heading', { name: '13/12/2026' })).toBeInTheDocument();
  });

  it('opens from the history, and "Fechar" returns to it', async () => {
    startAt(`/animals/${ANIMAL.estrela}?tab=history`);
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('link', { name: 'Foto de Estrela em 08/09/2024' }));

    fireEvent.click(await screen.findByRole('button', { name: 'Fechar' }));

    expect(await screen.findByRole('tab', { name: 'Histórico' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });

  it('closes with Esc', async () => {
    startAt(`/animals/${ANIMAL.estrela}?tab=history`);
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('link', { name: 'Foto de Estrela em 08/09/2024' }));
    await screen.findByRole('button', { name: 'Fechar' });

    fireEvent.keyDown(document.body, { key: 'Escape' });

    expect(await screen.findByRole('tab', { name: 'Histórico' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Fechar' })).not.toBeInTheDocument();
  });

  it('closes to the profile when the app was opened at the photo', async () => {
    startAt(`/animals/${ANIMAL.estrela}/photos/${OLDER}`);
    window.history.replaceState({ idx: 0 }, '');
    render(<App />, { wrapper: SampleHerd });

    fireEvent.click(await screen.findByRole('button', { name: 'Fechar' }));

    expect(await screen.findByRole('heading', { name: 'Estrela' })).toBeInTheDocument();
  });

  it('does not open the drawing of an animal without photos', () => {
    startAt(`/animals/${ANIMAL.morena}`);

    render(<App />, { wrapper: SampleHerd });

    expect(screen.getByRole('img', { name: 'Sem foto ainda' }).closest('a, button')).toBeNull();
  });

  it('says that a photo does not exist', async () => {
    startAt(`/animals/${ANIMAL.estrela}/photos/nenhuma`);

    render(<App />, { wrapper: SampleHerd });

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Não achamos esta foto.' })).toBeInTheDocument();
    });
  });
});
