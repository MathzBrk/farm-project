import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { IDBFactory } from 'fake-indexeddb';
import { type ReactNode, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { App } from '@/App';
import farmPicture from '@/assets/farm.jpg';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { useHerd } from '@/herd/herd-context';
import { logger } from '@/lib/logger';
import type { PhotoFiles } from '@/lib/reduce-image';
import { sampleHerd } from '@/mock/sample-herd';
import { ANIMAL } from '@/mock/sample-ids';

import { aNote, aSession, aSignIn, photoFiles } from '../../test/phone-data';
import { startAt } from '../../test/start-at';
import { FakeApi } from './api.fake';
import { Phone } from './phone';
import { type PhoneData, PhoneStore } from './phone-store';
import { PhoneHerd } from './PhoneHerd';

const herd = sampleHerd('2026-12-14');

function newApi(): FakeApi {
  const api = new FakeApi(herd, aSignIn());
  api.invitations.set('ABCD-EFGH', aSignIn({ token: 'new-token' }));
  return api;
}

const phoneAt = (api: FakeApi, store = new PhoneStore()) => new Phone(store, api, () => new Date());

const on = (phone: Phone) =>
  function Wrapper({ children }: { readonly children: ReactNode }) {
    return <PhoneHerd phone={phone}>{children}</PhoneHerd>;
  };

function CoverChooser({ files }: { readonly files: PhotoFiles }) {
  const { setFarmCover } = useHerd();
  const [answer, setAnswer] = useState<string | null>(null);
  return (
    <button
      type="button"
      aria-label="Trocar"
      onClick={() => void setFarmCover('farm', files).then(setAnswer)}
    >
      {answer}
    </button>
  );
}

interface Before {
  readonly token?: string | null;
  readonly waiting?: number;
}

/** Rosana entered before, and has the farm. */
async function prepareRosana({ token = 'token', waiting = 0 }: Before = {}) {
  const store = new PhoneStore();
  await store.signIn(aSession({ token }));
  await store.receive(herd, await store.load());
  await store.add(
    Array.from({ length: waiting }, () => aNote('Mancando')),
    aSession(),
  );
}

describe('PhoneHerd', () => {
  beforeEach(() => {
    globalThis.indexedDB = new IDBFactory();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('asks who it is on a new phone, and then opens the home screen', async () => {
    startAt('/animals');
    render(<App />, { wrapper: on(phoneAt(newApi())) });
    fireEvent.change(await screen.findByLabelText('Código do convite'), {
      target: { value: 'ABCD-EFGH' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(await screen.findByRole('heading', { name: 'Bom dia, Rosana' })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/');
    expect(screen.queryByText('Vistos por último')).not.toBeInTheDocument();
  });

  it('opens with the records of the phone, without internet', async () => {
    await prepareRosana({ waiting: 1 });
    const api = newApi();
    api.problem = 'unreachable';
    startAt('/settings');

    render(<App />, { wrapper: on(phoneAt(api)) });

    expect(await screen.findByText(/^1 anotação ainda não foi/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ajustes' })).toBeInTheDocument();
  });

  it('opens a farm kept before farms had a cover, with the picture of the app', async () => {
    await prepareRosana();
    const api = newApi();
    api.problem = 'unreachable';
    startAt('/');

    render(<App />, { wrapper: on(phoneAt(api)) });

    await screen.findByRole('heading', { name: 'Bom dia, Rosana' });
    const pictures = screen
      .getAllByRole('presentation')
      .map((picture) => picture.getAttribute('src'));
    expect(pictures).toContain(farmPicture);
  });

  it('says first that it is looking for the animals', async () => {
    await new PhoneStore().signIn(aSession());
    startAt('/');

    render(<App />, { wrapper: on(phoneAt(newApi())) });

    const firstTitle = await waitFor(() => screen.getByRole('heading').textContent);
    expect(firstTitle).toBe('Buscando os animais…');
  });

  it('explains when the first farm does not come, and tries again', async () => {
    const api = newApi();
    api.pullProblem = 'unreachable';
    await new PhoneStore().signIn(aSession());
    startAt('/');
    render(<App />, { wrapper: on(phoneAt(api)) });
    const retry = await screen.findByRole('button', { name: 'Tentar de novo' });
    api.pullProblem = null;

    fireEvent.click(retry);

    expect(await screen.findByRole('heading', { name: 'Bom dia, Rosana' })).toBeInTheDocument();
  });

  it('asks for a code when the session ended before the first farm', async () => {
    await new PhoneStore().signIn(aSession({ token: null }));
    startAt('/');

    render(<App />, { wrapper: on(phoneAt(newApi())) });

    expect(await screen.findByLabelText('Código do convite')).toBeInTheDocument();
  });

  it('offers a new code when the session ended, and the way back', async () => {
    await prepareRosana({ token: null });
    startAt('/entrar');
    render(<App />, { wrapper: on(phoneAt(newApi())) });

    fireEvent.click(await screen.findByRole('button', { name: 'Voltar para os animais' }));

    expect(await screen.findByRole('heading', { name: 'Bom dia, Rosana' })).toBeInTheDocument();
  });

  it.each([
    ['comes back to the screen', () => fireEvent(document, new Event('visibilitychange'))],
    ['gets the internet back', () => fireEvent(window, new Event('online'))],
  ])('receives the news when it %s', async (_trigger, happen) => {
    await prepareRosana();
    const api = newApi();
    const phone = phoneAt(api);
    startAt('/');
    render(<App />, { wrapper: on(phone) });
    await screen.findByRole('heading', { name: 'Bom dia, Rosana' });
    await waitFor(() => {
      expect(phone.getSnapshot().sending.status).toBe('sent');
    });
    const before = api.pullCount;

    happen();

    await waitFor(() => {
      expect(phone.getSnapshot().sending.status).toBe('sent');
    });
    expect(api.pullCount).toBe(before + 1);
  });

  it('stays quiet when the app goes to the background', async () => {
    await prepareRosana();
    const api = newApi();
    const phone = phoneAt(api);
    startAt('/');
    render(<App />, { wrapper: on(phone) });
    await waitFor(() => {
      expect(api.pullCount).toBe(1);
      expect(phone.getSnapshot().sending.status).toBe('sent');
    });
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');

    fireEvent(document, new Event('visibilitychange'));

    expect(phone.getSnapshot().sending.status).toBe('sent');
  });

  it('records with a form, and offers a photo', async () => {
    await prepareRosana();
    const api = newApi();
    startAt(`/animals/${ANIMAL.mimosa}/note`);
    render(<App />, { wrapper: on(phoneAt(api)) });
    fireEvent.change(await screen.findByLabelText('O que aconteceu'), {
      target: { value: 'Tossiu' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Guardar anotação' }));

    expect(await screen.findByRole('heading', { name: 'Mimosa' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Foto' })).toBeInTheDocument();
    await waitFor(() => {
      expect(api.farm.notes.at(-1)?.body).toBe('Tossiu');
    });
  });

  it('asks for a photo first in a new animal', async () => {
    await prepareRosana();
    startAt('/animals/new');

    render(<App />, { wrapper: on(phoneAt(newApi())) });

    expect(await screen.findByText('Passo 1 de 4')).toBeInTheDocument();
    expect(screen.getByLabelText('Tirar foto')).toBeInTheDocument();
  });

  it('shows a photo as soon as it is saved, and sends it', async () => {
    await prepareRosana();
    const api = newApi();
    startAt(`/animals/${ANIMAL.morena}/record/photo`);
    render(<App />, { wrapper: on(phoneAt(api)) });
    fireEvent.change(await screen.findByLabelText('Tirar foto'), {
      target: { files: [new File(['cow'], 'cow.jpg', { type: 'image/jpeg' })] },
    });

    fireEvent.click(await screen.findByRole('button', { name: 'Salvar' }));

    expect(await screen.findByRole('img', { name: 'Foto de Morena' })).toBeInTheDocument();
    await waitFor(() => {
      expect(api.files.size).toBe(1);
    });
  });

  it('gives a new cover of the farm to the phone, and its answer to the screen', async () => {
    const saved: unknown[] = [];
    class FullPhone extends Phone {
      override setFarmCover(photoId: string, files: PhotoFiles) {
        saved.push([photoId, files]);
        return Promise.resolve('NO_SPACE_FOR_PHOTO' as const);
      }
    }
    const files = photoFiles();
    await prepareRosana();
    startAt('/');
    render(<CoverChooser files={files} />, {
      wrapper: on(new FullPhone(new PhoneStore(), newApi(), () => new Date())),
    });

    fireEvent.click(await screen.findByRole('button', { name: 'Trocar' }));

    expect(await screen.findByText('NO_SPACE_FOR_PHOTO')).toBeInTheDocument();
    expect(saved).toEqual([['farm', files]]);
  });

  it('keeps the last animals opened for the next time', async () => {
    await prepareRosana();
    startAt(`/animals/${ANIMAL.mimosa}`);
    const first = render(<App />, { wrapper: on(phoneAt(newApi())) });
    await waitFor(async () => {
      expect((await new PhoneStore().load()).recentIds).toEqual([ANIMAL.mimosa]);
    });
    first.unmount();
    startAt('/');

    render(<App />, { wrapper: on(phoneAt(newApi())) });

    expect(await screen.findByText('Vistos por último')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Mimosa/ })).toBeInTheDocument();
  });

  it('says that something is wrong when the phone cannot be read', async () => {
    class BrokenStore extends PhoneStore {
      override load(): Promise<PhoneData> {
        return Promise.reject(new DOMException('Broken', 'UnknownError'));
      }
    }
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(logger, 'error').mockImplementation(() => undefined);
    startAt('/');

    render(
      <ErrorBoundary fallback={<p>Alguma coisa deu errado.</p>}>
        <PhoneHerd phone={phoneAt(newApi(), new BrokenStore())}>
          <App />
        </PhoneHerd>
      </ErrorBoundary>,
    );

    expect(await screen.findByText('Alguma coisa deu errado.')).toBeInTheDocument();
  });
});
