import { Link } from 'react-router';

import { AnimalAvatar } from '@/components/AnimalAvatar';
import { Highlight } from '@/components/Highlight';
import { RegisteredBy } from '@/components/RegisteredBy';
import { tagLabel } from '@/herd/animal-labels';
import { recentDay } from '@/herd/dates';
import { useHerd } from '@/herd/herd-context';
import { allNotes, type FoundNote, searchNotes } from '@/herd/note-search';
import { noteCount } from '@/herd/notes';

import { NoteFilterSheet } from './NoteFilterSheet';
import { useNoteFilter } from './use-note-filter';

/** "Anotações" in the search: every note of the herd, by word and by filter. */
export function NoteResults({ query }: { readonly query: string }) {
  const { animals, today } = useHerd();
  const [filter, setFilter] = useNoteFilter();
  const notes = allNotes(animals);
  const found = searchNotes(notes, query, filter, today);
  const showsAll = query.trim() === '' && Object.values(filter).every((value) => value === '');
  return (
    <div className="flex flex-col gap-3.5">
      <NoteFilterSheet
        notes={notes}
        foundCount={found.length}
        filter={filter}
        onChange={setFilter}
      />
      {found.length === 0 ? (
        <p role="status" className="py-5 text-center text-lg text-muted-foreground">
          Nenhuma anotação com isso.
          <br />
          Tente outra palavra ou limpe o filtro.
        </p>
      ) : (
        <section>
          <h2
            role="status"
            className="pt-1 text-xs font-semibold tracking-wider text-muted-foreground uppercase"
          >
            {showsAll ? 'Todas as anotações' : noteCount(found.length)}
          </h2>
          <ul>
            {found.map((one) => (
              <NoteRow key={one.note.id} found={one} query={query} />
            ))}
          </ul>
          <p className="pt-3.5 text-center text-sm text-muted-foreground">
            As anotações de cada animal também ficam na ficha dele.
          </p>
        </section>
      )}
    </div>
  );
}

interface NoteRowProps {
  readonly found: FoundNote;
  readonly query: string;
}

function NoteRow({ found: { note, animal }, query }: NoteRowProps) {
  const { today } = useHerd();
  const { animal: record } = animal.records;
  return (
    <li className="border-b">
      <Link
        to={`/animals/${animal.id}?tab=notes`}
        className="flex gap-3 rounded-md py-3.5 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <AnimalAvatar animal={animal} className="size-10" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex items-baseline justify-between gap-2">
            <p className="font-semibold">
              <Highlight text={animal.label} query={query} />
              {record.earTag !== null && record.name !== null && ` · ${tagLabel(record)}`}
            </p>
            <p className="shrink-0 text-sm text-muted-foreground">
              {recentDay(note.notedOn, today)}
            </p>
          </div>
          <p className="wrap-break-word whitespace-pre-line text-[#3f3f46]">
            <Highlight text={note.body} query={query} />
          </p>
          <RegisteredBy memberId={note.registeredBy} />
        </div>
      </Link>
    </li>
  );
}
