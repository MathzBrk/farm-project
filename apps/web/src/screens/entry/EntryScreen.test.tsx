import type { SignInRequest } from '@family-herd/contracts/access';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { SignInProblem } from '@/phone/phone';

import { EntryScreen } from './EntryScreen';

/** Answers each attempt with the next problem; without any left, the person enters. */
function aSignInThatSays(...problems: SignInProblem[]) {
  const requests: SignInRequest[] = [];
  const signIn = (request: SignInRequest) => {
    requests.push(request);
    return Promise.resolve(problems.shift() ?? null);
  };
  return { requests, signIn };
}

const openAt = (address: string) => {
  window.history.replaceState(null, '', address);
};

describe('EntryScreen', () => {
  it('waits for a tap to use the link, and takes it out of the address', () => {
    const { requests, signIn } = aSignInThatSays();
    openAt('/entrar#the-token');

    render(<EntryScreen signIn={signIn} onEntered={vi.fn()} onClose={null} />);

    expect(screen.getByRole('button', { name: 'Entrar' })).toBeEnabled();
    expect(screen.queryByLabelText('Código do convite')).not.toBeInTheDocument();
    expect(requests).toEqual([]);
    expect(window.location.href).not.toContain('the-token');
  });

  it('enters with the link', async () => {
    const { requests, signIn } = aSignInThatSays();
    const onEntered = vi.fn();
    openAt('/entrar#the-token');
    render(<EntryScreen signIn={signIn} onEntered={onEntered} onClose={null} />);

    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));

    await vi.waitFor(() => {
      expect(onEntered).toHaveBeenCalledOnce();
    });
    expect(requests).toEqual([{ link: 'the-token' }]);
  });

  it('reads a link opened with the screen already open', () => {
    openAt('/entrar');
    render(<EntryScreen signIn={vi.fn()} onEntered={vi.fn()} onClose={null} />);
    openAt('/entrar#the-token');

    act(() => {
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });

    expect(screen.queryByLabelText('Código do convite')).not.toBeInTheDocument();
    expect(window.location.href).not.toContain('the-token');
  });

  it('enters with the code, once even with a double tap', async () => {
    const { requests, signIn } = aSignInThatSays();
    const onEntered = vi.fn();
    openAt('/');
    render(<EntryScreen signIn={signIn} onEntered={onEntered} onClose={null} />);
    fireEvent.change(screen.getByLabelText('Código do convite'), {
      target: { value: 'abcd-efgh' },
    });
    const button = screen.getByRole('button', { name: 'Entrar' });

    fireEvent.click(button);
    fireEvent.click(button);

    await vi.waitFor(() => {
      expect(onEntered).toHaveBeenCalledOnce();
    });
    expect(requests).toEqual([{ code: 'abcd-efgh' }]);
  });

  it('asks for the code before anything else', () => {
    openAt('/');

    render(<EntryScreen signIn={vi.fn()} onEntered={vi.fn()} onClose={null} />);

    expect(screen.getByRole('button', { name: 'Digite o código' })).toBeDisabled();
  });

  it.each<[SignInProblem, RegExp]>([
    [{ reason: 'unreachable' }, /precisa de internet/],
    [{ reason: 'unauthenticated' }, /^Esse código não funcionou/],
    [{ reason: 'too-many-attempts' }, /^Foram muitas tentativas/],
    [{ reason: 'failed' }, /^Não deu para entrar agora/],
    [{ reason: 'not-saved' }, /^Não deu para salvar neste celular/],
    [{ reason: 'send-first', count: 2, photoCount: 0 }, /ainda tem 2 anotações para enviar/],
    [{ reason: 'send-first', count: 0, photoCount: 1 }, /ainda tem 1 foto para enviar/],
    [
      { reason: 'someone-else', owner: 'Rosana', count: 1, photoCount: 0 },
      /ainda tem 1 anotação de Rosana para enviar/,
    ],
  ])('says what to do: %o', async (problem, message) => {
    openAt('/');
    render(
      <EntryScreen signIn={aSignInThatSays(problem).signIn} onEntered={vi.fn()} onClose={null} />,
    );
    fireEvent.change(screen.getByLabelText('Código do convite'), { target: { value: 'ABCD' } });

    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.getByLabelText('Código do convite')).toHaveValue('ABCD');
  });

  it('asks for the code when the link was already used', async () => {
    openAt('/entrar#the-token');
    const { signIn } = aSignInThatSays({ reason: 'unauthenticated' });
    render(<EntryScreen signIn={signIn} onEntered={vi.fn()} onClose={null} />);

    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(await screen.findByLabelText('Código do convite')).toBeInTheDocument();
    expect(screen.getByText(/^Este link já foi usado ou venceu/)).toBeInTheDocument();
  });

  it.each<[SignInProblem, RegExp]>([
    [{ reason: 'send-first', count: 1, photoCount: 0 }, /abra o link do convite de novo/],
    [{ reason: 'not-saved' }, /Digite o código do convite\./],
  ])('says how to go on after the link: %o', async (problem, message) => {
    openAt('/entrar#the-token');
    const { signIn } = aSignInThatSays(problem);
    render(<EntryScreen signIn={signIn} onEntered={vi.fn()} onClose={null} />);

    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(await screen.findByText(message)).toBeInTheDocument();
  });

  it('forgets the answer of an old link when a new one is opened', async () => {
    let answerOldLink: (problem: SignInProblem) => void = () => undefined;
    const signIn = () =>
      new Promise<SignInProblem>((resolve) => {
        answerOldLink = resolve;
      });
    openAt('/entrar#old');
    render(<EntryScreen signIn={signIn} onEntered={vi.fn()} onClose={null} />);
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    openAt('/entrar#new');
    fireEvent(window, new HashChangeEvent('hashchange'));

    await act(async () => {
      answerOldLink({ reason: 'unauthenticated' });
      await Promise.resolve();
    });

    expect(screen.getByRole('button', { name: 'Entrar' })).toBeEnabled();
    expect(screen.queryByLabelText('Código do convite')).not.toBeInTheDocument();
    expect(screen.queryByText(/já foi usado/)).not.toBeInTheDocument();
  });

  it('keeps the link when there is no internet', async () => {
    openAt('/entrar#the-token');
    const { requests, signIn } = aSignInThatSays({ reason: 'unreachable' });
    render(<EntryScreen signIn={signIn} onEntered={vi.fn()} onClose={null} />);
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    await screen.findByText(/precisa de internet/);

    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(requests).toEqual([{ link: 'the-token' }, { link: 'the-token' }]);
  });
});
