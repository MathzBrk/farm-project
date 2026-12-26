import { Check, ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, useParams } from 'react-router';

import { AnimalAvatar } from '@/components/AnimalAvatar';
import { Button } from '@/components/ui/button';
import { semenLabel } from '@/herd/animal-labels';
import type { AnimalView } from '@/herd/animal-view';
import { stillbornLabel } from '@/herd/births';
import { useHerd } from '@/herd/herd-context';
import { NotFoundScreen } from '@/screens/not-found/NotFoundScreen';
import { useFormAnimal } from '@/screens/record/use-recording';

/** What was just recorded: the mother, the father and each calf, which opens its profile. */
export function CalvingDoneScreen() {
  const mother = useFormAnimal();
  const { calvingId } = useParams();
  const { animals } = useHerd();
  const { calvings, inseminations } = mother.records;
  const calving = calvings.find(({ id }) => id === calvingId);
  if (!calving) return <NotFoundScreen>Não achamos este parto.</NotFoundScreen>;

  const calves = animals.filter(({ records }) => records.animal.calvingId === calving.id);
  const insemination = inseminations.find(({ id }) => id === calving.inseminationId);
  const father = calves[0]?.father ?? insemination?.fatherName ?? null;
  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col items-center gap-4.5 px-5 py-8">
      {calves.length > 0 && (
        <span className="flex size-21 items-center justify-center rounded-full bg-primary text-primary-foreground">
          <Check aria-hidden className="size-11" strokeWidth={3} />
        </span>
      )}
      <h1 className="text-center text-6xl font-bold tracking-tight">{titleOf(calves)}</h1>
      <div className="flex w-full flex-col gap-2.5 rounded-2xl border p-4">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(8rem,100%),1fr))] gap-2.5">
          <Link
            to={`/animals/${mother.id}`}
            className="rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <Parent relation="Mãe" name={mother.label}>
              <AnimalAvatar animal={mother} className="size-13" />
            </Parent>
          </Link>
          <Parent relation="Pai" name={semenLabel(father)} />
        </div>
        {calves.length > 0 && <div className="mx-auto h-5.5 w-[3px] bg-border" />}
        {calves.map((calf) => (
          <CalfLink key={calf.id} calf={calf} />
        ))}
        {calving.stillbornCount > 0 && (
          <p className="py-2 text-center text-lg text-muted-foreground">
            {stillbornLabel(calving.stillbornCount)}
          </p>
        )}
      </div>
      <Button asChild variant="outline" size="lg" className="w-full">
        <Link to="/">Voltar ao início</Link>
      </Button>
    </main>
  );
}

/** Nobody celebrates a calving without a live calf. */
function titleOf(calves: readonly AnimalView[]): string {
  if (calves.length === 0) return 'Parto anotado';
  const areFemale = calves.every(({ records }) => records.animal.sex === 'F');
  if (calves.length > 1) {
    return `Nasceram ${String(calves.length)} ${areFemale ? 'bezerras' : 'bezerros'}!`;
  }
  return areFemale ? 'Nasceu uma bezerra!' : 'Nasceu um bezerro!';
}

interface ParentProps {
  readonly relation: string;
  readonly name: string;
  readonly children?: ReactNode;
}

function Parent({ relation, name, children }: ParentProps) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-1 rounded-xl bg-muted p-2.5 text-center">
      {children}
      <p className="text-sm text-muted-foreground">{relation}</p>
      <p className="text-lg font-semibold">{name}</p>
    </div>
  );
}

function CalfLink({ calf }: { readonly calf: AnimalView }) {
  return (
    <Link
      to={`/animals/${calf.id}`}
      className="flex items-center gap-3 rounded-xl border-[1.5px] border-primary px-3.5 py-2 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <AnimalAvatar animal={calf} className="size-14" />
      <span className="min-w-0 flex-1">
        <span className="block text-xl font-semibold">{calf.label}</span>
        <span className="block text-muted-foreground">
          {calf.records.animal.sex === 'F' ? 'Fêmea' : 'Macho'} · ver ficha
        </span>
      </span>
      <ChevronRight aria-hidden className="size-5 shrink-0 text-[#a1a1aa]" />
    </Link>
  );
}
