import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';
import { describe, expect, it } from 'vitest';

import { App } from '@/App';
import { Toaster } from '@/components/ui/sonner';
import { animalViews } from '@/herd/animal-view';
import { type Herd, HerdContext } from '@/herd/herd-context';
import { sampleHerd } from '@/mock/sample-herd';
import { ANIMAL, photoId } from '@/mock/sample-ids';
import { SampleHerd } from '@/mock/SampleHerd';

import { aHerd } from '../../../test/a-herd';
import { startAt } from '../../../test/start-at';
import PhotoScreen from './PhotoScreen';

/** Estrela has these two. */
const OLDER = photoId(0);
const LATEST = photoId(1);

/** The older photo of Estrela, on a phone that answers the way the test wants. */
function photoOn(
  herd: Partial<Herd>,
  coverPhotoId: string | null = null,
  here: readonly string[] = [OLDER, LATEST],
) {
  const farm = sampleHerd('2026-12-14');
  const animals = farm.animals.map((animal) =>
    animal.id === ANIMAL.estrela ? { ...animal, coverPhotoId } : animal,
  );
  const small = new Map(here.map((id) => [id, `blob:${id}`]));
  const estrela = animalViews(
    { ...farm, animals },
    { small, isReceiving: false, farmCoverId: null },
    '2026-12-14',
  ).find(({ id }) => id === ANIMAL.estrela);
  return (
    <HerdContext value={aHerd(herd)}>
      <MemoryRouter initialEntries={[`/photos/${OLDER}`]}>
        <Routes>
          <Route element={<Outlet context={estrela} />}>
            <Route path="photos/:photoId" element={<PhotoScreen />} />
          </Route>
          <Route path="*" element={<p>O perfil</p>} />
        </Routes>
        <Toaster />
      </MemoryRouter>
    </HerdContext>
  );
}

/** Keeps what the screen records, and never finishes saving. */
function aSlowPhone() {
  const recorded: unknown[] = [];
  const record: Herd['record'] = (operations) => {
    recorded.push(...operations);
    return new Promise(() => undefined);
  };
  return { recorded, record };
}

const CHOOSE = 'Usar como foto principal';
const BACK_TO_LATEST = 'Voltar a usar a mais recente';

describe('PhotoActions', () => {
  it('chooses the photo as the main one', () => {
    const { recorded, record } = aSlowPhone();
    render(photoOn({ record }));

    fireEvent.click(screen.getByRole('button', { name: CHOOSE }));

    expect(recorded).toEqual([
      { type: 'setCoverPhoto', data: { animalId: ANIMAL.estrela, photoId: OLDER } },
    ]);
  });

  it('goes back to the latest from the chosen one', () => {
    const { recorded, record } = aSlowPhone();
    render(photoOn({ record }, OLDER));

    fireEvent.click(screen.getByRole('button', { name: BACK_TO_LATEST }));

    expect(recorded).toEqual([
      { type: 'setCoverPhoto', data: { animalId: ANIMAL.estrela, photoId: null } },
    ]);
  });

  it('records once when it is tapped again while it saves', () => {
    const { recorded, record } = aSlowPhone();
    render(photoOn({ record }));
    fireEvent.click(screen.getByRole('button', { name: CHOOSE }));

    fireEvent.click(screen.getByRole('button', { name: CHOOSE }));

    expect(recorded).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Apagar foto' })).toBeDisabled();
  });

  it('asks before deleting', () => {
    const { recorded, record } = aSlowPhone();
    render(photoOn({ record }));

    fireEvent.click(screen.getByRole('button', { name: 'Apagar foto' }));

    expect(screen.getByRole('dialog', { name: 'Apagar esta foto?' })).toBeInTheDocument();
    expect(screen.getByText('Ela some para toda a família.')).toBeInTheDocument();
    expect(recorded).toEqual([]);
  });

  it('starts the question on the way out, for who uses a keyboard', () => {
    render(photoOn({}));

    fireEvent.click(screen.getByRole('button', { name: 'Apagar foto' }));

    expect(screen.getByRole('button', { name: 'Cancelar' })).toHaveFocus();
  });

  it('says why a photo is not on this phone, and can still be closed', () => {
    render(photoOn({}, null, [LATEST]));

    expect(screen.getByText('Ainda não chegou do celular de Rosana')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Fechar' })).toBeInTheDocument();
  });

  it('deletes the photo after the question', () => {
    const { recorded, record } = aSlowPhone();
    render(photoOn({ record }));
    fireEvent.click(screen.getByRole('button', { name: 'Apagar foto' }));

    fireEvent.click(screen.getByRole('button', { name: 'Apagar foto' }));

    expect(recorded).toEqual([
      { type: 'voidRecord', data: { recordType: 'photo', recordId: OLDER } },
    ]);
  });

  it('changes nothing when the person gives up', () => {
    const { recorded, record } = aSlowPhone();
    render(photoOn({ record }));
    fireEvent.click(screen.getByRole('button', { name: 'Apagar foto' }));

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Fechar' })).toBeInTheDocument();
    expect(recorded).toEqual([]);
  });

  it('closes only the question with Esc', () => {
    render(photoOn({}));
    fireEvent.click(screen.getByRole('button', { name: 'Apagar foto' }));

    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Fechar' })).toBeInTheDocument();
  });

  it('stays on the photo and says so when the phone cannot save', async () => {
    render(photoOn({ record: () => Promise.resolve('NOT_SAVED') }));
    fireEvent.click(screen.getByRole('button', { name: 'Apagar foto' }));

    fireEvent.click(screen.getByRole('button', { name: 'Apagar foto' }));

    expect(
      await screen.findByText('Não deu para salvar neste celular. Tente de novo.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '08/09/2024' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Apagar foto' })).toBeEnabled();
  });

  it('shows the next photo on the profile after deleting the main one', async () => {
    startAt(`/animals/${ANIMAL.estrela}`);
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('link', { name: 'Foto de Estrela' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Apagar foto' }));

    fireEvent.click(screen.getByRole('button', { name: 'Apagar foto' }));

    expect(await screen.findByText('Foto apagada')).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Foto de Estrela' })).toHaveAttribute(
      'href',
      `/animals/${ANIMAL.estrela}/photos/${OLDER}`,
    );
  });
});
