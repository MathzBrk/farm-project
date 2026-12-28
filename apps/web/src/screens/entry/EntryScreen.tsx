import type { SignInRequest } from '@family-herd/contracts/access';
import { useEffect, useState } from 'react';

import { APP_NAME } from '@/app-name';
import { TextField } from '@/components/TextField';
import { Button } from '@/components/ui/button';
import type { SignInProblem } from '@/phone/phone';

import { entryMessage } from './entry-messages';

/** The address of the links that the family receives: `/entrar#<token>`. */
export const ENTRY_ADDRESS = '/entrar';

interface EntryScreenProps {
  readonly signIn: (request: SignInRequest) => Promise<SignInProblem | null>;
  readonly onEntered: () => void;
  /** Back to the app, when this phone already has the animals. */
  readonly onClose: (() => void) | null;
}

/** Who is on this phone. It is asked once: with the link of the invitation, or with its code. */
export function EntryScreen({ signIn, onEntered, onClose }: EntryScreenProps) {
  const { link, message, showProblem } = useAttempt();
  const [code, setCode] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const isCodeMissing = link === null && code.trim() === '';

  const enter = async () => {
    setIsBusy(true);
    const problem = await signIn(link === null ? { code } : { link });
    if (!problem) {
      onEntered();
      return;
    }
    setIsBusy(false);
    showProblem(problem, link);
  };

  return (
    <main className="mx-auto min-h-dvh max-w-lg">
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (!isBusy && !isCodeMissing) void enter();
        }}
        className="flex min-h-dvh flex-col gap-5 px-5 pt-12 pb-6"
      >
        <header className="flex flex-col gap-2">
          <h1 className="text-7xl font-bold tracking-tight">{APP_NAME}</h1>
          <p className="text-xl text-muted-foreground">
            {link === null
              ? 'Digite o código do seu convite. É só desta vez.'
              : 'Toque em Entrar para usar o aplicativo neste celular. É só desta vez.'}
          </p>
        </header>
        {link === null && (
          <TextField
            label="Código do convite"
            placeholder="ABCD-EFGH"
            autoCapitalize="characters"
            spellCheck={false}
            value={code}
            onChange={setCode}
          />
        )}
        <p role="alert" className="text-xl font-semibold text-destructive-foreground">
          {isBusy ? null : message}
        </p>
        <div className="mt-auto flex flex-col gap-2.5">
          <Button type="submit" size="lg" disabled={isBusy || isCodeMissing}>
            {buttonText(isBusy, isCodeMissing)}
          </Button>
          {onClose && (
            <Button variant="outline" size="lg" disabled={isBusy} onClick={onClose}>
              Voltar para os animais
            </Button>
          )}
        </div>
      </form>
    </main>
  );
}

function buttonText(isBusy: boolean, isCodeMissing: boolean): string {
  if (isBusy) return 'Entrando…';
  return isCodeMissing ? 'Digite o código' : 'Entrar';
}

/** The link works only once: after these answers, the code is what is left. */
const isLinkUsed = ({ reason }: SignInProblem) =>
  reason === 'unauthenticated' || reason === 'someone-else' || reason === 'not-saved';

/**
 * What is being tried, and why it did not work. The token of the link leaves the address as soon
 * as it is read, so nobody copies it.
 */
function useAttempt() {
  const [{ link, message }, setAttempt] = useState<Attempt>(newAttempt);
  useEffect(() => {
    const hideLink = () => {
      window.history.replaceState(null, '', window.location.pathname);
    };
    // The link was opened with this screen already open: the page does not load again.
    const readAgain = () => {
      setAttempt(newAttempt());
      hideLink();
    };
    hideLink();
    window.addEventListener('hashchange', readAgain);
    return () => {
      window.removeEventListener('hashchange', readAgain);
    };
  }, []);
  const showProblem = (problem: SignInProblem, tried: string | null) => {
    setAttempt((current) => {
      // Another link was opened in the meantime: this answer is not about it.
      if (current.link !== tried) return current;
      return {
        link: isLinkUsed(problem) ? null : tried,
        message: entryMessage(problem, tried !== null),
      };
    });
  };
  return { link, message, showProblem };
}

interface Attempt {
  /** Null to ask for the code. */
  readonly link: string | null;
  readonly message: string | null;
}

const newAttempt = (): Attempt => ({ link: linkInAddress(), message: null });

function linkInAddress(): string | null {
  const { pathname, hash } = window.location;
  return pathname === ENTRY_ADDRESS && hash.length > 1 ? hash.slice(1) : null;
}
