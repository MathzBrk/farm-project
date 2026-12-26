import type { ReactNode } from 'react';
import { Link } from 'react-router';

import { Button } from '@/components/ui/button';

/** Says what was not found, and gives a way out. */
export function NotFoundScreen({ children }: { readonly children: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col justify-center gap-5 p-5 text-center">
      <h1 className="text-5xl font-bold">{children}</h1>
      <Button asChild>
        <Link to="/animals">Ver os animais</Link>
      </Button>
    </div>
  );
}
