import { ChevronLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router';

import { Button } from './ui/button';

interface BackButtonProps {
  /** Where to go when the app was opened at this address, so there is nothing to go back to. */
  readonly fallback: string;
  readonly children: ReactNode;
}

/** Goes back like the button of the phone, so searches and filters stay as they were. */
export function BackButton({ fallback, children }: BackButtonProps) {
  const navigate = useNavigate();
  return (
    <Button
      variant="ghost"
      size="text"
      className="gap-0.5 self-start pr-2 text-foreground"
      onClick={() => {
        void (isFirstScreen() ? navigate(fallback, { replace: true }) : navigate(-1));
      }}
    >
      <ChevronLeft aria-hidden className="size-5.5" />
      {children}
    </Button>
  );
}

/**
 * React Router numbers each step in the browser's history. The number survives a search that
 * replaces the address while the person types, which a new key for each address does not.
 */
const isFirstScreen = () => {
  const state = window.history.state as { readonly idx?: number } | null;
  return (state?.idx ?? 0) === 0;
};
