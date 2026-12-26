import { AnimalAvatar } from '@/components/AnimalAvatar';
import { PictureRow } from '@/components/PictureRow';
import { SectionHeader } from '@/components/SectionHeader';
import type { AnimalView } from '@/herd/animal-view';
import { birthsOf, stillbornLabel } from '@/herd/births';
import { fullDate } from '@/herd/dates';
import { useHerd } from '@/herd/herd-context';

type Birth = ReturnType<typeof birthsOf>[number];

export function OffspringTab({ animal }: { readonly animal: AnimalView }) {
  const births = birthsOf(animal.records);
  const count = animal.records.offspring.length;
  return (
    <section>
      <SectionHeader title="Crias" summary={count === 1 ? '1 cria' : `${String(count)} crias`} />
      {births.length === 0 && (
        <p className="py-2.5 text-md text-muted-foreground">Ainda não deu cria.</p>
      )}
      <ul>
        {births.map((birth) => (
          <BirthRows key={birth.id} birth={birth} />
        ))}
      </ul>
    </section>
  );
}

/** One row for each calf. A birth without a live calf has one row, which opens nothing. */
function BirthRows({ birth }: { readonly birth: Birth }) {
  const { animals, memberName } = useHerd();
  const { position, date, calves, stillbornCount } = birth;
  const caption = `${String(position)}ª cria · ${date === null ? 'sem data' : fullDate(date)}`;
  const registeredBy = `anotado por ${memberName(birth.registeredBy)}`;
  if (calves.length === 0) {
    return (
      <PictureRow
        picture={<AnimalAvatar animal={{ cover: null }} />}
        caption={caption}
        title={stillbornCount === 1 ? 'Nasceu morto' : stillbornLabel(stillbornCount)}
        details={registeredBy}
      />
    );
  }
  const details = [
    inseminationsLabel(birth.inseminationCount),
    ...(stillbornCount > 0 ? [stillbornLabel(stillbornCount)] : []),
    registeredBy,
  ].join(' · ');
  return animals
    .filter(({ id }) => calves.some((calf) => calf.id === id))
    .map((calf) => (
      <PictureRow
        key={calf.id}
        to={`/animals/${calf.id}`}
        picture={<AnimalAvatar animal={calf} />}
        caption={caption}
        title={calf.label}
        details={details}
      />
    ));
}

function inseminationsLabel(count: number): string {
  if (count === 0) return 'sem inseminação anotada';
  return count === 1 ? '1 inseminação' : `${String(count)} inseminações`;
}
