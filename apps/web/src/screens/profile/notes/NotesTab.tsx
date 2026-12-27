import { PencilLine } from 'lucide-react';
import { Link } from 'react-router';

import { RegisteredBy } from '@/components/RegisteredBy';
import { Button } from '@/components/ui/button';
import { animalMention } from '@/herd/animal-labels';
import type { AnimalView } from '@/herd/animal-view';
import { recentDay } from '@/herd/dates';
import { useHerd } from '@/herd/herd-context';
import { noteCount, notesOf } from '@/herd/notes';

/** What the family wrote about the animal. */
export function NotesTab({ animal }: { readonly animal: AnimalView }) {
  const { today } = useHerd();
  const notes = notesOf(animal);
  const { records, mother, id } = animal;
  return (
    <div className="flex flex-col gap-3.5">
      {records.animal.exit === null && (
        <Button asChild variant="outline">
          <Link to={`/animals/${id}/note`}>
            <PencilLine aria-hidden />
            Anotar sobre {animalMention(records.animal, mother)}
          </Link>
        </Button>
      )}
      {notes.length === 0 ? (
        <p className="py-3 text-muted-foreground">
          Nada anotado ainda. Dá para anotar remédio, vacina, se está mancando, se está brava…
        </p>
      ) : (
        <>
          <p className="text-md text-muted-foreground">{noteCount(notes.length)}</p>
          <ul>
            {notes.map(({ id: noteId, notedOn, body, registeredBy }) => (
              <li key={noteId} className="flex flex-col gap-1.5 border-b py-3.5 first:pt-0">
                <p className="text-sm font-semibold text-muted-foreground">
                  {recentDay(notedOn, today)}
                </p>
                <p className="text-lg wrap-break-word whitespace-pre-line">{body}</p>
                <RegisteredBy memberId={registeredBy} />
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
