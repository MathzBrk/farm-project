import type { Action } from '@family-herd/domain/herd';
import { Plus } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';

import { Button } from '@/components/ui/button';
import type { AnimalView } from '@/herd/animal-view';

/** What can be recorded now. The domain decides it, from the history of the animal. */
export function ProfileActions({ animal }: { readonly animal: AnimalView }) {
  const { id, actions, breeding } = animal;
  const offers = (action: Action) => actions.includes(action);
  const record = (event: string) => `/animals/${id}/record/${event}`;
  return (
    <div className="flex flex-col gap-2">
      {offers('registerPregnancy') && (
        <ActionLink to={record('pregnancy')} variant="default">
          <Plus aria-hidden />
          Ficou prenhe
        </ActionLink>
      )}
      {offers('registerInsemination') && breeding.type === 'open' && (
        <ActionLink to={record('insemination')} variant="default">
          <Plus aria-hidden />
          Inseminou
        </ActionLink>
      )}
      <Pair>
        {offers('registerInsemination') && breeding.type === 'inseminated' && (
          <ActionLink to={record('insemination')}>Inseminou de novo</ActionLink>
        )}
        {offers('registerExistingPregnancy') && (
          <ActionLink to={record('existing-pregnancy')}>Já está prenhe</ActionLink>
        )}
      </Pair>
      {offers('registerPregnancyLoss') && (
        <ActionLink to={record('pregnancy-loss')}>Perdeu a cria</ActionLink>
      )}
    </div>
  );
}

interface ActionLinkProps {
  readonly to: string;
  /** Outlined, unless it is the main thing to do now. */
  readonly variant?: 'default' | 'outline' | 'ghost' | 'destructive';
  readonly children: ReactNode;
}

const ActionLink = ({ to, variant = 'outline', children }: ActionLinkProps) => (
  <Button asChild variant={variant}>
    <Link to={to}>{children}</Link>
  </Button>
);

/** Two buttons side by side; one below the other with a larger text. */
const Pair = ({ children }: { readonly children: ReactNode }) => (
  <div className="grid grid-cols-[repeat(auto-fit,minmax(min(9rem,100%),1fr))] gap-2 empty:hidden">
    {children}
  </div>
);
