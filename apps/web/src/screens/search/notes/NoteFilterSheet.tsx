import { ListFilter } from 'lucide-react';
import { useState } from 'react';

import { AnimalAvatar } from '@/components/AnimalAvatar';
import { PillGroup } from '@/components/PillGroup';
import { Button } from '@/components/ui/button';
import { Sheet, SheetClose, SheetContent, SheetTrigger } from '@/components/ui/sheet';
import { tagLabel } from '@/herd/animal-labels';
import type { AnimalView } from '@/herd/animal-view';
import { useHerd } from '@/herd/herd-context';
import { type FoundNote, type NoteFilter, PERIODS } from '@/herd/note-search';
import { noteCount } from '@/herd/notes';

const PILL =
  'min-h-12 rounded-full border px-3.5 font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/50';

interface NoteFilterSheetProps {
  /** Without the filter: it offers only the animals and the people that have notes. */
  readonly notes: readonly FoundNote[];
  readonly foundCount: number;
  readonly filter: NoteFilter;
  readonly onChange: (changes: Partial<NoteFilter>) => void;
}

export function NoteFilterSheet({ notes, foundCount, filter, onChange }: NoteFilterSheetProps) {
  const { memberName } = useHerd();
  const [isOpen, setIsOpen] = useState(false);
  const animals = [...new Set(notes.map(({ animal }) => animal))].map(animalChoice);
  const members = [...new Set(notes.map(({ note }) => note.registeredBy))];
  const summary = summaryOf(filter, animals, memberName);
  return (
    <Sheet open={isOpen} onOpenChange={setIsOpen}>
      <div className="flex flex-wrap items-center gap-2">
        <SheetTrigger className={`${PILL} inline-flex items-center gap-2`}>
          <ListFilter aria-hidden className="size-4.5" />
          Filtrar
        </SheetTrigger>
        {summary !== '' && (
          <button
            type="button"
            className={`${PILL} bg-foreground text-md text-background`}
            onClick={() => {
              setIsOpen(true);
            }}
          >
            {summary}
          </button>
        )}
      </div>
      <SheetContent
        title="Filtrar anotações"
        action={
          <Button
            variant="ghost"
            size="text"
            className="px-2 text-muted-foreground"
            onClick={() => {
              onChange({ animalId: '', period: '', memberId: '' });
            }}
          >
            Limpar
          </Button>
        }
      >
        <PillGroup
          legend="Sobre quem"
          choices={[{ value: '', label: 'Todos' }, ...animals]}
          value={filter.animalId}
          onChange={(animalId) => {
            onChange({ animalId });
          }}
        />
        <PillGroup
          legend="Quando"
          choices={[{ value: '', label: 'Qualquer data' }, ...PERIODS]}
          value={filter.period}
          onChange={(period) => {
            onChange({ period });
          }}
        />
        <PillGroup
          legend="Quem anotou"
          choices={[
            { value: '', label: 'Todos' },
            ...members.map((id) => ({ value: id, label: memberName(id) })),
          ]}
          value={filter.memberId}
          onChange={(memberId) => {
            onChange({ memberId });
          }}
        />
        <SheetClose asChild>
          <Button>{foundCount === 0 ? 'Nenhuma anotação' : `Ver ${noteCount(foundCount)}`}</Button>
        </SheetClose>
      </SheetContent>
    </Sheet>
  );
}

/** With the tag when another animal has the same name. */
const animalChoice = (animal: AnimalView, _: number, all: readonly AnimalView[]) => ({
  value: animal.id,
  label:
    all.filter(({ label }) => label === animal.label).length > 1
      ? `${animal.label} · ${tagLabel(animal.records.animal)}`
      : animal.label,
  picture: <AnimalAvatar animal={animal} className="-ml-1.5 size-7" />,
});

/** "Mimosa · Esta semana · por Junior" */
function summaryOf(
  { animalId, period, memberId }: NoteFilter,
  animals: readonly { readonly value: string; readonly label: string }[],
  memberName: (id: string) => string,
): string {
  return [
    animals.find(({ value }) => value === animalId)?.label,
    PERIODS.find(({ value }) => value === period)?.label,
    memberId && `por ${memberName(memberId)}`,
  ]
    .filter(Boolean)
    .join(' · ');
}
