import type { ReactNode } from 'react';
import { Link } from 'react-router';

import { breedAndTag } from '@/herd/animal-labels';
import type { AnimalView } from '@/herd/animal-view';

import { AnimalAvatar } from './AnimalAvatar';
import { Badge } from './ui/badge';

interface AnimalRowProps {
  readonly animal: AnimalView;
  /** The name with something more, such as the searched letters marked. */
  readonly name?: ReactNode;
  /** Under the name. Without it, the tag and the breed. */
  readonly details?: string;
  /** Where a tap goes. Without it, the profile. */
  readonly to?: string;
  /** One more line, such as why a search found the animal. */
  readonly children?: ReactNode;
}

/** An animal in a list. */
export function AnimalRow({ animal, name, details, to, children }: AnimalRowProps) {
  return (
    <li className="border-b">
      <Link
        to={to ?? `/animals/${animal.id}`}
        className="flex items-center gap-3 rounded-md py-3 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <AnimalAvatar animal={animal} />
        <div className="min-w-0 flex-1">
          <p className="text-xl font-semibold">{name ?? animal.label}</p>
          <p className="text-md text-muted-foreground">
            {details ?? breedAndTag(animal.records.animal)}
          </p>
          {children}
        </div>
        <Badge>{animal.stateLabel}</Badge>
      </Link>
    </li>
  );
}
