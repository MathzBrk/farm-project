import { act, fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { App } from '@/App';
import farmPicture from '@/assets/farm.jpg';
import { type Herd, HerdContext } from '@/herd/herd-context';
import { ANIMAL } from '@/mock/sample-ids';
import { SampleHerd } from '@/mock/SampleHerd';

import { aHerd } from '../../../test/a-herd';
import { startAt } from '../../../test/start-at';

/** Longer than the simulated sending. */
const A_WHILE = 3000;

const withHerd = (herd: Partial<Herd>) =>
  function Wrapper({ children }: { readonly children: ReactNode }) {
    return <HerdContext value={aHerd(herd)}>{children}</HerdContext>;
  };

describe('SettingsScreen', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('opens from the home screen, with the farm and who uses the app', () => {
    startAt('/');
    render(<App />, { wrapper: SampleHerd });

    fireEvent.click(screen.getByRole('link', { name: 'Ajustes de Rosana' }));

    expect(screen.getByRole('heading', { name: 'Fazenda Boa Vista' })).toBeInTheDocument();
    expect(screen.getByText('11 animais · 3 pessoas usando')).toBeInTheDocument();
    const people = screen.getAllByRole('listitem').map(({ textContent }) => textContent);
    expect(people).toEqual(['RRosana (este celular)', 'JJunior', 'MMatheus']);
  });

  it('shows the picture of the app while the farm has no photo, and how to change it', () => {
    startAt('/settings');

    render(<App />, { wrapper: SampleHerd });

    expect(screen.getByRole('img', { name: 'Foto da fazenda' })).toHaveAttribute(
      'src',
      farmPicture,
    );
    expect(screen.getByRole('link', { name: 'Trocar foto da fazenda' })).toHaveAttribute(
      'href',
      '/settings/farm-photo',
    );
  });

  it('shows the photo of the farm', () => {
    const farm = { name: 'Fazenda Boa Vista', cover: { photoId: 'farm', small: 'blob:small' } };
    startAt('/settings');

    render(<App />, { wrapper: withHerd({ farm }) });

    expect(screen.getByRole('img', { name: 'Foto da fazenda' })).toHaveAttribute(
      'src',
      'blob:small',
    );
  });

  it('says calmly what is waiting, without a mark on the tab', () => {
    startAt('/settings');

    render(<App />, { wrapper: SampleHerd });

    expect(within(screen.getByRole('main')).getByRole('status')).toHaveTextContent(
      '2 anotações ainda não foram para os outros celulares.',
    );
    expect(screen.getByRole('link', { name: 'Ajustes' })).toBeInTheDocument();
  });

  it.each([
    [1, 0, '1 anotação ainda não foi para os outros celulares. Vai sozinha'],
    [0, 1, 'Anotações enviadas. 1 foto ainda não foi para os outros celulares. Vai sozinha'],
    [0, 3, 'Anotações enviadas. 3 fotos ainda não foram para os outros celulares. Vão sozinhas'],
    [2, 1, '2 anotações e 1 foto ainda não foram para os outros celulares. Vão sozinhas'],
  ])('says what waits: %i records and %i photos', (count, photoCount, text) => {
    const sending = { status: 'waiting', count, photoCount } as const;
    startAt('/settings');

    render(<App />, { wrapper: withHerd({ sending }) });

    expect(screen.getByText(`${text} quando tiver internet.`)).toBeInTheDocument();
    expect(screen.queryByText('Tudo enviado.')).not.toBeInTheDocument();
  });

  it('sends when only photos wait', () => {
    const sendNow = vi.fn();
    const sending = { status: 'waiting', count: 0, photoCount: 2 } as const;
    startAt('/settings');
    render(<App />, { wrapper: withHerd({ sending, sendNow }) });

    fireEvent.click(screen.getByRole('button', { name: 'Enviar agora' }));

    expect(sendNow).toHaveBeenCalledOnce();
  });

  it('says that no photo was lost when only photos could not go', () => {
    const sending = { status: 'failed', count: 0, photoCount: 2 } as const;
    startAt('/settings');

    render(<App />, { wrapper: withHerd({ sending }) });

    expect(
      screen.getByText(
        'Anotações enviadas. Não deu para enviar 2 fotos agora, mas nada se perdeu. Vamos tentar de novo quando tiver internet.',
      ),
    ).toBeInTheDocument();
  });

  it('counts a new record as waiting', async () => {
    startAt(`/animals/${ANIMAL.mimosa}/note`);
    render(<App />, { wrapper: SampleHerd });
    fireEvent.change(screen.getByLabelText('O que aconteceu'), { target: { value: 'Tossiu' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar anotação' }));

    fireEvent.click(await screen.findByRole('link', { name: 'Ajustes' }));

    expect(screen.getByText(/^3 anotações ainda não foram/)).toBeInTheDocument();
  });

  it('sends everything when there is internet', () => {
    startAt('/settings');
    vi.useFakeTimers({ now: new Date() });
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar agora' }));

    act(() => {
      vi.advanceTimersByTime(A_WHILE);
    });

    expect(screen.getByText('Tudo enviado.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Enviar agora' })).not.toBeInTheDocument();
  });

  it('marks the tab only when it could not send', () => {
    startAt('/settings');
    vi.useFakeTimers({ now: new Date() });
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar agora' }));

    act(() => {
      vi.advanceTimersByTime(A_WHILE);
    });

    expect(
      screen.getByText(/^Não deu para enviar agora, mas nada se perdeu\./),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ajustes, não deu para enviar' })).toBeInTheDocument();
  });

  it('sends by itself when the internet is back', () => {
    startAt('/settings');
    vi.useFakeTimers({ now: new Date() });
    const isOnline = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    render(<App />, { wrapper: SampleHerd });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar agora' }));
    act(() => {
      vi.advanceTimersByTime(A_WHILE);
    });
    isOnline.mockReturnValue(true);

    fireEvent(window, new Event('online'));

    act(() => {
      vi.advanceTimersByTime(A_WHILE);
    });
    expect(screen.getByText('Tudo enviado.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ajustes' })).toBeInTheDocument();
  });

  it('asks for a new code when the session ended', () => {
    startAt('/settings');

    render(<App />, {
      wrapper: withHerd({ sending: { status: 'signed-out', count: 2, photoCount: 0 } }),
    });

    expect(within(screen.getByRole('main')).getByRole('status')).toHaveTextContent(
      'Este celular precisa de um código novo para falar com a família. Nada se perdeu: 2 anotações esperam aqui.',
    );
    expect(screen.getByRole('link', { name: 'Usar um código novo' })).toHaveAttribute(
      'href',
      '/entrar',
    );
    expect(
      screen.getByRole('link', { name: 'Ajustes, precisa de um código novo' }),
    ).toBeInTheDocument();
  });

  it('offers to look for the news again, without a mark on the tab', () => {
    const sendNow = vi.fn();
    const sending = { status: 'not-received', count: 0, photoCount: 0 } as const;
    startAt('/settings');
    render(<App />, { wrapper: withHerd({ sending, sendNow }) });

    fireEvent.click(screen.getByRole('button', { name: 'Buscar agora' }));

    expect(sendNow).toHaveBeenCalledOnce();
    expect(
      screen.getByText('Não deu para buscar as novidades da família agora. Vamos tentar de novo.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ajustes' })).toBeInTheDocument();
  });

  it('says that it is looking for the news when nothing waits', () => {
    startAt('/settings');

    render(<App />, {
      wrapper: withHerd({ sending: { status: 'sending', count: 0, photoCount: 0 } }),
    });

    expect(screen.getByText('Buscando as novidades da família…')).toBeInTheDocument();
    expect(within(screen.getByRole('main')).queryByRole('button')).not.toBeInTheDocument();
  });

  it('shows what was not accepted until it is read, with a mark on the tab', () => {
    const dismissNotice = vi.fn();
    const notices = [
      { id: 1, title: 'Parto · Estrela · 10/12', reason: 'Isso já foi anotado.' },
      { id: 2, title: 'Anotação · Lua · Hoje', reason: 'Não achamos esse animal.' },
    ];
    startAt('/settings');
    render(<App />, { wrapper: withHerd({ notices, dismissNotice }) });

    fireEvent.click(screen.getByRole('button', { name: 'Entendi: Anotação · Lua · Hoje' }));

    expect(dismissNotice).toHaveBeenCalledExactlyOnceWith(2);
    expect(screen.getByRole('heading', { name: 'O que não deu certo' })).toHaveFocus();
    expect(screen.getByText('Parto · Estrela · 10/12')).toBeInTheDocument();
    expect(screen.getByText('Isso já foi anotado.')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Ajustes, tem algo que não deu certo' }),
    ).toBeInTheDocument();
  });

  it('goes on from the title of the screen after the last notice', () => {
    const notices = [{ id: 1, title: 'Anotação · Lua · Hoje', reason: 'Isso já foi anotado.' }];
    startAt('/settings');
    render(<App />, { wrapper: withHerd({ notices }) });

    fireEvent.click(screen.getByRole('button', { name: 'Entendi: Anotação · Lua · Hoje' }));

    expect(screen.getByRole('heading', { name: 'Ajustes' })).toHaveFocus();
  });
});
