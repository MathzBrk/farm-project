import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { App } from '@/App';
import { ANIMAL } from '@/mock/sample-ids';
import { SampleHerd } from '@/mock/SampleHerd';

import { startAt } from '../../../test/start-at';

/** Longer than the simulated sending. */
const A_WHILE = 3000;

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

  it('says calmly what is waiting, without a mark on the tab', () => {
    startAt('/settings');

    render(<App />, { wrapper: SampleHerd });

    expect(within(screen.getByRole('main')).getByRole('status')).toHaveTextContent(
      '2 registros ainda não foram para os outros celulares.',
    );
    expect(screen.getByRole('link', { name: 'Ajustes' })).toBeInTheDocument();
  });

  it('counts a new record as waiting', async () => {
    startAt(`/animals/${ANIMAL.mimosa}/note`);
    render(<App />, { wrapper: SampleHerd });
    fireEvent.change(screen.getByLabelText('O que aconteceu'), { target: { value: 'Tossiu' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar anotação' }));

    fireEvent.click(await screen.findByRole('link', { name: 'Ajustes' }));

    expect(screen.getByText(/^3 registros ainda não foram/)).toBeInTheDocument();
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
});
