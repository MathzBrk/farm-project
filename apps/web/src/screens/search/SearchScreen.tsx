import { Search } from 'lucide-react';
import { useState } from 'react';
import { NavigationType, useNavigationType } from 'react-router';

import { AnimalRow } from '@/components/AnimalRow';
import { BackButton } from '@/components/BackButton';
import { Highlight } from '@/components/Highlight';
import { SearchField } from '@/components/SearchField';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { animalCount } from '@/herd/animal-labels';
import { useHerd } from '@/herd/herd-context';
import { type AnimalMatch, searchAnimals } from '@/herd/search';
import { useAddressParam } from '@/lib/use-address-param';

import { NoteResults } from './notes/NoteResults';

const SECTION_TITLE = 'pt-1 text-xs font-semibold tracking-wider text-muted-foreground uppercase';

export function SearchScreen() {
  const [query, setQuery] = useAddressParam('q');
  const [place, setPlace] = useAddressParam('in');
  const inNotes = place === 'notes';
  // Who tapped the search wants to type. Who came back wants to see the results, not the keyboard.
  const navigationType = useNavigationType();
  const [isGoingBack] = useState(navigationType === NavigationType.Pop);

  return (
    <div className="flex flex-col gap-3.5 px-5 pt-2.5 pb-7">
      <BackButton fallback="/">Início</BackButton>
      <h1 className="-mt-1.5 text-7xl font-bold tracking-tight">Procurar</h1>
      <SearchField
        focusOnOpen={!isGoingBack}
        label="Procurar"
        placeholder={inNotes ? 'Palavra ou nome do animal' : 'Nome, nº do brinco ou raça'}
        value={query}
        onChange={setQuery}
      />
      <Tabs
        value={inNotes ? 'notes' : 'animals'}
        onValueChange={(chosen) => {
          setPlace(chosen === 'notes' ? chosen : '');
        }}
        className="flex flex-col gap-3.5"
      >
        <TabsList aria-label="Onde procurar">
          <TabsTrigger value="animals">Animais</TabsTrigger>
          <TabsTrigger value="notes">Anotações</TabsTrigger>
        </TabsList>
        <TabsContent value="animals" className="flex flex-col gap-3.5">
          {query.trim() ? <Results query={query} onSearch={setQuery} /> : <LastOpened />}
        </TabsContent>
        <TabsContent value="notes">
          <NoteResults query={query} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function LastOpened() {
  const { recent } = useHerd();
  return (
    <>
      <p className="text-muted-foreground">
        Dá para procurar pelo nome, pelo número do brinco ou pela raça.
      </p>
      <section>
        <h2 className={SECTION_TITLE}>Vistos por último</h2>
        <ul>
          {recent.map((animal) => (
            <AnimalRow key={animal.id} animal={animal} />
          ))}
        </ul>
      </section>
    </>
  );
}

interface ResultsProps {
  readonly query: string;
  readonly onSearch: (query: string) => void;
}

function Results({ query, onSearch }: ResultsProps) {
  const { animals } = useHerd();
  const { matches, suggestion } = searchAnimals(animals, query);
  if (matches.length === 0) {
    return (
      <p role="status" className="py-5 text-center text-lg text-muted-foreground">
        Nenhum animal encontrado.
        <br />
        Tente o número do brinco ou a raça.
      </p>
    );
  }
  return (
    <>
      {suggestion !== null && (
        <button
          type="button"
          onClick={() => {
            onSearch(suggestion);
          }}
          className="flex min-h-12 items-center gap-2 rounded-lg border px-3.5 py-3 text-left text-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <Search aria-hidden className="size-4.5 shrink-0" />
          <span>
            Você quis dizer <strong className="text-primary">{suggestion}</strong>?
          </span>
        </button>
      )}
      <section>
        <h2 role="status" className={SECTION_TITLE}>
          {animalCount(matches.length)}
        </h2>
        <ul>
          {matches.map((match) => (
            <Match key={match.animal.id} match={match} query={query} />
          ))}
        </ul>
      </section>
    </>
  );
}

interface MatchProps {
  readonly match: AnimalMatch;
  readonly query: string;
}

function Match({ match: { animal, reason }, query }: MatchProps) {
  return (
    <AnimalRow animal={animal} name={<Highlight text={animal.label} query={query} />}>
      {reason !== null && <p className="text-sm text-soft-foreground">{reason}</p>}
    </AnimalRow>
  );
}
