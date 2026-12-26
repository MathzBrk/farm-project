import { Link } from 'react-router';

import { AnimalAvatar } from '@/components/AnimalAvatar';
import { useHerd } from '@/herd/herd-context';
import { type Topic, topicsOf } from '@/herd/topics';

/** "Eventos": the questions about the whole herd, each one with its answer. */
export function EventsScreen() {
  const { animals, today } = useHerd();
  return (
    <div className="px-5 pt-7 pb-7">
      <h1 className="text-7xl font-bold tracking-tight">O que aconteceu</h1>
      <p className="text-lg text-muted-foreground">Toque num assunto para ver os animais.</p>
      <ul className="mt-4 grid grid-cols-[repeat(auto-fit,minmax(min(9rem,100%),1fr))] gap-2.5">
        {topicsOf(animals, today).map((topic) => (
          <Tile key={topic.slug} topic={topic} />
        ))}
      </ul>
    </div>
  );
}

function Tile({ topic: { slug, label, details, items } }: { readonly topic: Topic }) {
  return (
    <li>
      <Link
        to={`/events/${slug}`}
        className="flex h-full min-h-33 flex-col rounded-xl border px-3.5 py-3 shadow-xs outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <div className="flex -space-x-2.5">
            {items.length === 0 && <span className="size-10.5 rounded-full bg-muted" />}
            {items.slice(0, 2).map(({ id, animal }) => (
              <AnimalAvatar
                key={id}
                animal={animal}
                className="size-10.5 border-2 border-background"
              />
            ))}
          </div>
          <span className="text-6xl font-bold">{slug === 'latest' ? '›' : items.length}</span>
        </div>
        <span className="text-lg font-semibold">{label}</span>
        <span className="text-sm text-muted-foreground">{details}</span>
      </Link>
    </li>
  );
}
