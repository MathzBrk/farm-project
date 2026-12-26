import type { Action } from '@family-herd/domain/herd';
import { Plus } from 'lucide-react';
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
      {offers('registerInsemination') && breeding.type === 'open' && (
        <Button asChild>
          <Link to={record('insemination')}>
            <Plus aria-hidden />
            Inseminou
          </Link>
        </Button>
      )}
      {offers('registerInsemination') && breeding.type === 'inseminated' && (
        <Button asChild variant="outline">
          <Link to={record('insemination')}>Inseminou de novo</Link>
        </Button>
      )}
    </div>
  );
}
