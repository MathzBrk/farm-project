import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router';

import { AnimalAvatar } from '@/components/AnimalAvatar';
import { Badge } from '@/components/ui/badge';
import { animalCount } from '@/herd/animal-labels';
import { type DueCow, dueSoon, estimateLabel, firstGroupLabel } from '@/herd/due-soon';
import { useHerd } from '@/herd/herd-context';

/** The cows about to calve: one by name, several by count, none without a card. */
export function DueSoonCard() {
  const { animals } = useHerd();
  const cows = dueSoon(animals);
  const [first, ...others] = cows;
  if (!first) return null;
  return others.length === 0 ? <OneCow cow={first} /> : <SeveralCows cows={cows} />;
}

function OneCow({ cow: { animal, estimate } }: { readonly cow: DueCow }) {
  return (
    <Link
      to={`/animals/${animal.id}`}
      className="flex items-center gap-3 rounded-xl border px-4 py-3.5 shadow-xs outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <AnimalAvatar animal={animal} className="size-13" />
      <div className="flex-1">
        <h2 className="text-sm text-muted-foreground">Vai parir logo · estimativa</h2>
        <p className="text-3xl font-bold">{animal.label}</p>
        <p className="text-md text-muted-foreground">{estimateLabel(estimate)}</p>
      </div>
      <ChevronRight aria-hidden className="size-5 shrink-0 text-[#a1a1aa]" />
    </Link>
  );
}

function SeveralCows({ cows }: { readonly cows: readonly DueCow[] }) {
  return (
    <Link
      to="/events/due"
      className="flex flex-col gap-3 rounded-xl border p-4 shadow-xs outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Vão parir logo</h2>
        <Badge variant="outline">estimativa</Badge>
      </div>
      <div className="flex items-center gap-3">
        <div className="flex shrink-0 -space-x-3.5">
          {cows.slice(0, 3).map(({ animal }) => (
            <AnimalAvatar
              key={animal.id}
              animal={animal}
              className="size-11.5 border-2 border-background"
            />
          ))}
        </div>
        <div className="flex-1">
          <p className="text-5xl font-bold tracking-tight">{animalCount(cows.length)}</p>
          <p className="text-md text-muted-foreground">{firstGroupLabel(cows)}</p>
        </div>
        <ChevronRight aria-hidden className="size-5 shrink-0 text-[#a1a1aa]" />
      </div>
    </Link>
  );
}
