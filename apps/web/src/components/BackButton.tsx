import { ChevronLeft } from 'lucide-react';
import type { ReactNode } from 'react';

import { useGoBack } from '@/lib/use-go-back';

import { Button } from './ui/button';

interface BackButtonProps {
  /** Where to go when there is nothing to go back to. */
  readonly fallback: string;
  readonly children: ReactNode;
}

export function BackButton({ fallback, children }: BackButtonProps) {
  const goBack = useGoBack(fallback);
  return (
    <Button
      variant="ghost"
      size="text"
      className="gap-0.5 self-start pr-2 text-foreground"
      onClick={goBack}
    >
      <ChevronLeft aria-hidden className="size-5.5" />
      {children}
    </Button>
  );
}
