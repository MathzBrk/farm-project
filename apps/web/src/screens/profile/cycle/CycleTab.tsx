import { cn } from 'cn';
import { Check } from 'lucide-react';

import { SectionHeader } from '@/components/SectionHeader';
import { Badge } from '@/components/ui/badge';
import { semenLabel } from '@/herd/animal-labels';
import type { AnimalView } from '@/herd/animal-view';
import { cycleSteps, inseminationResults } from '@/herd/cycle';
import { fullDate } from '@/herd/dates';
import { useHerd } from '@/herd/herd-context';

export function CycleTab({ animal }: { readonly animal: AnimalView }) {
  return (
    <div className="flex flex-col gap-4.5">
      {animal.records.animal.exit === null && <CurrentCycle animal={animal} />}
      <Inseminations animal={animal} />
    </div>
  );
}

function CurrentCycle({ animal: { records, breeding } }: { readonly animal: AnimalView }) {
  const { today } = useHerd();
  return (
    <section className="flex flex-col gap-3 border-b pb-4.5">
      <h2 className="text-sm font-semibold tracking-wide text-muted-foreground uppercase">Agora</h2>
      <ol className="flex flex-col gap-3">
        {cycleSteps(records, breeding, today).map(({ label, isDone, details }) => (
          <li key={label} className="flex items-center gap-3">
            <span
              className={cn(
                'flex size-7 shrink-0 items-center justify-center rounded-full border-[1.5px]',
                isDone && 'border-primary bg-primary text-primary-foreground',
              )}
            >
              {isDone && <Check aria-label="Feito" className="size-4" strokeWidth={3} />}
            </span>
            <p className="flex flex-1 flex-wrap justify-between gap-x-3">
              <span className="text-lg font-semibold">{label}</span>
              <span className="text-md text-muted-foreground">{details}</span>
            </p>
          </li>
        ))}
      </ol>
    </section>
  );
}

const RESULTS = {
  took: { label: 'Pegou', look: 'border-transparent bg-soft text-soft-foreground' },
  didNotTake: { label: 'Não pegou', look: '' },
  waiting: { label: 'Esperando', look: 'border-[#b7d3be] text-primary' },
} as const;

function Inseminations({ animal: { records, breeding } }: { readonly animal: AnimalView }) {
  const { memberName } = useHerd();
  const views = inseminationResults(records, breeding);
  const took = views.filter(({ result }) => result === 'took').length;
  return (
    <section>
      <SectionHeader title="Inseminações" summary={summaryOf(views.length, took)} />
      {views.length === 0 && (
        <p className="py-2.5 text-md text-muted-foreground">Nenhuma inseminação anotada.</p>
      )}
      <ul>
        {views.map(({ insemination, position, result }) => (
          <li key={insemination.id} className="flex items-center gap-3 border-b py-3">
            <div className="flex-1">
              <p className="text-lg font-semibold">{semenLabel(insemination.fatherName)}</p>
              <p className="text-sm text-muted-foreground">
                {position}ª · {fullDate(insemination.occurredOn)} · por{' '}
                {memberName(insemination.registeredBy)}
              </p>
            </div>
            {result !== 'unknown' && (
              <Badge variant="outline" className={RESULTS[result].look}>
                {RESULTS[result].label}
              </Badge>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function summaryOf(count: number, took: number): string {
  if (count === 0) return 'nenhuma anotada';
  const total = count === 1 ? '1 inseminação' : `${String(count)} inseminações`;
  if (took === 0) return total;
  return `${total}, ${took === 1 ? '1 pegou' : `${String(took)} pegaram`}`;
}
