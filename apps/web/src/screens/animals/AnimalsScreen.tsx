import { cn } from 'cn';

import { AnimalRow } from '@/components/AnimalRow';
import { SearchField } from '@/components/SearchField';
import { Button } from '@/components/ui/button';
import { animalCount, byLabel } from '@/herd/animal-labels';
import type { AnimalView } from '@/herd/animal-view';
import { useHerd } from '@/herd/herd-context';
import { matchesNameOrTag } from '@/herd/search';
import { useAddressParam } from '@/lib/use-address-param';

interface Filter {
  /** How the address says it. The first filter is the usual one, so it says nothing. */
  readonly value: string;
  readonly label: string;
  readonly includes: (animal: AnimalView['records']['animal']) => boolean;
}

const FILTERS: readonly Filter[] = [
  { value: '', label: 'No rebanho', includes: ({ exit }) => !exit },
  { value: 'females', label: 'Fêmeas', includes: ({ exit, sex }) => !exit && sex === 'F' },
  { value: 'males', label: 'Machos', includes: ({ exit, sex }) => !exit && sex === 'M' },
  { value: 'left', label: 'Saíram', includes: ({ exit }) => exit !== null },
];

export function AnimalsScreen() {
  const { animals } = useHerd();
  const [query, setQuery] = useAddressParam('q');
  const [filter, setFilter] = useAddressParam('filter');
  const { includes } = FILTERS.find(({ value }) => value === filter) ?? { includes: () => true };
  const matches = animals.filter((animal) => matchesNameOrTag(animal, query)).toSorted(byLabel);
  const found = matches.filter((animal) => includes(animal.records.animal));

  return (
    <div className="flex flex-col gap-3.5 px-5 pt-5.5 pb-7">
      <div className="flex items-baseline justify-between gap-3">
        <h1 className="text-7xl font-bold tracking-tight">Animais</h1>
        <p role="status" className="text-md text-muted-foreground">
          {animalCount(found.length)}
        </p>
      </div>
      <SearchField
        label="Procurar animal"
        placeholder="Procurar por nome ou número"
        value={query}
        onChange={setQuery}
      />
      <Filters current={filter} onChange={setFilter} />
      {found.length > 0 ? (
        <ul>
          {found.map((animal) => (
            <AnimalRow key={animal.id} animal={animal} />
          ))}
        </ul>
      ) : (
        <NothingFound query={query} elsewhere={matches} onChange={setFilter} />
      )}
    </div>
  );
}

interface NothingFoundProps {
  readonly query: string;
  /** What the search finds without the filter. */
  readonly elsewhere: readonly AnimalView[];
  readonly onChange: (filter: string) => void;
}

function NothingFound({ query, elsewhere, onChange }: NothingFoundProps) {
  const other = FILTERS.find(({ includes }) =>
    elsewhere.some(({ records }) => includes(records.animal)),
  );
  if (!query || !other) {
    return (
      <p className="py-6 text-center text-lg text-muted-foreground">
        {query ? 'Nenhum animal com esse nome ou número.' : 'Nenhum animal por enquanto.'}
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-3.5 py-6 text-center text-lg text-muted-foreground">
      <p>Não está nesta lista, mas achamos em “{other.label}”.</p>
      <Button
        variant="outline"
        onClick={() => {
          onChange(other.value);
        }}
      >
        Ver em “{other.label}”
      </Button>
    </div>
  );
}

interface FiltersProps {
  readonly current: string;
  readonly onChange: (value: string) => void;
}

function Filters({ current, onChange }: FiltersProps) {
  return (
    <div
      role="group"
      aria-label="Mostrar"
      className="-mx-5 flex scrollbar-none gap-2 overflow-x-auto px-5 py-1"
    >
      {FILTERS.map(({ value, label }) => (
        <button
          key={value}
          type="button"
          aria-pressed={value === current}
          onClick={() => {
            onChange(value);
          }}
          className={cn(
            'min-h-12 shrink-0 rounded-full border px-4 text-md font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
            value === current && 'border-primary bg-primary text-primary-foreground',
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
