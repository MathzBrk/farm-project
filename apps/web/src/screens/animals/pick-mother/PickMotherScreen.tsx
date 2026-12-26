import { AnimalRow } from '@/components/AnimalRow';
import { SearchField } from '@/components/SearchField';
import { Button } from '@/components/ui/button';
import { byLabel } from '@/herd/animal-labels';
import type { AnimalView } from '@/herd/animal-view';
import { useHerd } from '@/herd/herd-context';
import { matchesNameOrTag } from '@/herd/search';
import { useAddressParam } from '@/lib/use-address-param';
import { useGoBack } from '@/lib/use-go-back';

/** The first question of "Parto" on the home screen: which cow calved. */
export function PickMotherScreen() {
  const { animals } = useHerd();
  const [query, setQuery] = useAddressParam('q');
  const cancel = useGoBack('/');
  const found = animals
    .filter((animal) => canCalve(animal) && matchesNameOrTag(animal, query))
    .toSorted((one, other) => pregnantFirst(one, other) || byLabel(one, other));
  return (
    <div className="flex flex-col gap-3.5 px-5 pt-5.5 pb-7">
      <div className="flex items-center gap-2.5 rounded-lg border border-[#b7d3be] bg-soft px-3.5 py-3">
        <div className="min-w-0 flex-1 text-soft-foreground">
          <h1 className="text-lg font-semibold">Registrar parto</h1>
          <p className="text-md">Toque na mãe que pariu.</p>
        </div>
        <Button
          variant="outline"
          className="min-h-12 border-[#b7d3be] text-md text-soft-foreground shadow-none"
          onClick={cancel}
        >
          Cancelar
        </Button>
      </div>
      <SearchField
        label="Procurar a mãe"
        placeholder="Procurar por nome ou número"
        value={query}
        onChange={setQuery}
      />
      {found.length > 0 ? (
        <ul>
          {found.map((animal) => (
            <AnimalRow key={animal.id} animal={animal} to={`/animals/${animal.id}/calving`} />
          ))}
        </ul>
      ) : (
        <p className="py-6 text-center text-lg text-muted-foreground">
          {query ? 'Nenhuma fêmea com esse nome ou número.' : 'Nenhuma fêmea por enquanto.'}
        </p>
      )}
    </div>
  );
}

const canCalve = ({ records: { animal }, isNursing }: AnimalView) =>
  animal.sex === 'F' && animal.exit === null && !isNursing;

const pregnantFirst = (one: AnimalView, other: AnimalView) =>
  Number(other.breeding.type === 'pregnant') - Number(one.breeding.type === 'pregnant');
