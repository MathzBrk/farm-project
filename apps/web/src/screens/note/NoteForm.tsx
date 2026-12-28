import type { LocalDate } from '@family-herd/domain/herd';
import { PencilLine, X } from 'lucide-react';
import { useState } from 'react';

import { DayField } from '@/components/DayField';
import { Button } from '@/components/ui/button';
import { animalMention } from '@/herd/animal-labels';
import { useHerd } from '@/herd/herd-context';
import { newId } from '@/lib/new-id';
import { useFormAnimal, useRecording } from '@/screens/record/use-recording';

/** The contracts refuse a longer one. */
const LONGEST_NOTE = 5000;

/** "Anotar sobre a Mimosa": free text and its day. */
export function NoteForm() {
  const animal = useFormAnimal();
  const { today, member } = useHerd();
  const [noteId] = useState(newId);
  const [body, setBody] = useState('');
  const [day, setDay] = useState<LocalDate | null>(today);

  const operationsOrMissing = () => {
    if (body.trim() === '') return 'Escreva algo para guardar';
    if (day === null) return 'Escolha o dia';
    const data = { noteId, animalId: animal.id, body, notedOn: day };
    return [{ type: 'registerNote' as const, data }];
  };
  const { isBusy, problem, onSave, onClose } = useRecording(animal, {
    operations: operationsOrMissing(),
    message: 'Anotação guardada',
  });

  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col gap-3.5 px-5 pt-2.5 pb-6">
      <Button
        variant="ghost"
        size="text"
        onClick={onClose}
        className="gap-1 self-start pr-2 text-foreground"
      >
        <X aria-hidden className="size-5" />
        Cancelar
      </Button>
      <h1 className="text-6xl font-bold tracking-tight">
        Anotar sobre {animalMention(animal.records.animal, animal.mother)}
      </h1>
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (problem === null) onSave();
        }}
        className="flex flex-col gap-3.5"
      >
        <fieldset disabled={isBusy} className="contents">
          <textarea
            aria-label="O que aconteceu"
            placeholder="Escreva o que aconteceu. Ex.: dei vermífugo, está mancando, tomou vacina..."
            rows={5}
            maxLength={LONGEST_NOTE}
            value={body}
            onChange={(event) => {
              setBody(event.target.value);
            }}
            className="rounded-lg border px-3.5 py-3 text-xl leading-normal outline-none placeholder:text-muted-foreground focus:border-[#a7c9af] focus:ring-3 focus:ring-[#e3f0e5]"
          />
          <p className="-mt-1.5 flex gap-2 text-md text-muted-foreground">
            <PencilLine aria-hidden className="mt-0.5 size-4 shrink-0" />
            Dica: o microfone do teclado escreve o que você falar.
          </p>
          <DayField pills legend="Quando?" value={day} onChange={setDay} />
        </fieldset>
        <p className="text-md text-muted-foreground">Vai ficar no nome de {member.name}.</p>
        <Button type="submit" disabled={problem !== null}>
          {problem ?? 'Guardar anotação'}
        </Button>
      </form>
    </main>
  );
}
