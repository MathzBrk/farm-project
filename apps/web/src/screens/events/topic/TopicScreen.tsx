import { ChevronRight } from 'lucide-react';
import { Link, useParams } from 'react-router';

import { AnimalAvatar } from '@/components/AnimalAvatar';
import { BackButton } from '@/components/BackButton';
import { RegisteredBy } from '@/components/RegisteredBy';
import { tagLabel } from '@/herd/animal-labels';
import { useHerd } from '@/herd/herd-context';
import { type TopicItem, topicsOf } from '@/herd/topics';
import { NotFoundScreen } from '@/screens/not-found/NotFoundScreen';

/** The animals behind one tile of "Eventos", each one with the reason it is there. */
export function TopicScreen() {
  const { topic: slug } = useParams();
  const { animals, today } = useHerd();
  const topic = topicsOf(animals, today).find((one) => one.slug === slug);
  if (!topic) return <NotFoundScreen>Não achamos esta página.</NotFoundScreen>;

  const { label, count, details, items } = topic;
  const groups = [...new Set(items.map(({ group }) => group))];
  return (
    <div className="flex flex-col px-5 pt-2.5 pb-7">
      <BackButton fallback="/events">Eventos</BackButton>
      <h1 className="mt-2 text-7xl font-bold tracking-tight">{label}</h1>
      <p className="pt-1 text-md text-muted-foreground">
        {count} · {details}
      </p>
      {items.length === 0 && (
        <p className="py-7 text-lg text-muted-foreground">Nenhum animal por enquanto.</p>
      )}
      {groups.map((group) => (
        <section key={group ?? ''} className="pt-4">
          {group && (
            <h2 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
              {group}
            </h2>
          )}
          <ul>
            {items
              .filter((item) => item.group === group)
              .map((item) => (
                <TopicRow key={item.id} item={item} />
              ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function TopicRow({ item: { animal, info, registeredBy } }: { readonly item: TopicItem }) {
  return (
    <li className="border-b">
      <Link
        to={`/animals/${animal.id}`}
        className="flex items-center gap-3 rounded-md py-3 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <AnimalAvatar animal={animal} />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <p className="text-xl font-semibold">
            {animal.label}{' '}
            <span className="text-md font-normal text-muted-foreground">
              {tagLabel(animal.records.animal)}
            </span>
          </p>
          <p className="text-md text-[#3f3f46]">{info}</p>
          <RegisteredBy memberId={registeredBy} />
        </div>
        <ChevronRight aria-hidden className="size-5 shrink-0 text-[#a1a1aa]" />
      </Link>
    </li>
  );
}
