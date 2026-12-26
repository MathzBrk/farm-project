import { ChevronLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router';

import { Button } from './ui/button';

interface BackButtonProps {
  /** Where to go when the app was opened at this address, so there is nothing to go back to. */
  readonly fallback: string;
  readonly children: ReactNode;
}

/** Goes back like the button of the phone, so searches and filters stay as they were. */
export function BackButton({ fallback, children }: BackButtonProps) {
  const navigate = useNavigate();
  const isFirstScreen = useLocation().key === 'default';
  return (
    <Button
      variant="ghost"
      size="text"
      className="gap-0.5 self-start pr-2 text-foreground"
      onClick={() => {
        void (isFirstScreen ? navigate(fallback, { replace: true }) : navigate(-1));
      }}
    >
      <ChevronLeft aria-hidden className="size-5.5" />
      {children}
    </Button>
  );
}
