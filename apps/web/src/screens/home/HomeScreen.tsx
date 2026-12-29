import { Plus, Search } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';

import farmPicture from '@/assets/farm.jpg';
import { AnimalRow } from '@/components/AnimalRow';
import { LargePhoto } from '@/components/LargePhoto';
import { Button } from '@/components/ui/button';
import { tagLabel } from '@/herd/animal-labels';
import { greetingAt, weekdayAndDay } from '@/herd/dates';
import { useHerd } from '@/herd/herd-context';

import { DueSoonCard } from './DueSoonCard';

export function HomeScreen() {
  const { recent } = useHerd();
  return (
    <>
      <Greeting />
      <div className="relative -mt-6.5 px-5">
        <Link
          to="/search"
          className="flex min-h-13 items-center gap-2.5 rounded-lg border bg-background px-3.5 text-lg text-muted-foreground shadow-[0_8px_24px_rgb(0_0_0/0.12)] outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <Search aria-hidden className="size-5 shrink-0" />
          Procurar por nome, brinco ou raça
        </Link>
      </div>
      <div className="flex flex-col gap-5 px-5 pt-5 pb-7">
        <DueSoonCard />
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(9rem,100%),1fr))] gap-2.5">
          <Button asChild>
            <Link to="/animals/pick-mother">
              <Plus aria-hidden />
              Parto
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/animals/new">
              <Plus aria-hidden />
              Novo animal
            </Link>
          </Button>
        </div>
        {recent.length > 0 && (
          <section>
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-semibold">Vistos por último</h2>
              <Link
                to="/animals"
                className="flex min-h-12 items-center rounded-md text-md font-semibold text-primary outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                Ver todos
              </Link>
            </div>
            <ul>
              {recent.map((animal) => (
                <AnimalRow
                  key={animal.id}
                  animal={animal}
                  details={tagLabel(animal.records.animal)}
                />
              ))}
            </ul>
          </section>
        )}
      </div>
    </>
  );
}

const coverLook = 'absolute inset-0 size-full object-cover';

function Greeting() {
  const { farm, member, today } = useHerd();
  const [greeting] = useState(() => greetingAt(new Date()));
  return (
    <div className="relative flex min-h-62.5 flex-col justify-end text-white">
      {farm.cover ? (
        <LargePhoto photo={farm.cover} alt="" className={coverLook} />
      ) : (
        <img src={farmPicture} alt="" className={coverLook} />
      )}
      <div className="absolute inset-0 bg-linear-to-b from-black/35 via-black/5 via-40% to-black/55" />
      <Link
        to="/settings"
        aria-label={`Ajustes de ${member.name}`}
        className="absolute top-4.5 right-5 flex size-12 items-center justify-center rounded-full bg-white/92 text-lg font-bold text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring"
      >
        {member.name.charAt(0)}
      </Link>
      <div className="relative px-5 pt-20 pb-11">
        <p className="text-md">
          {weekdayAndDay(today)} · {farm.name}
        </p>
        <h1 className="text-8xl font-bold tracking-tight">
          {greeting}, {member.name}
        </h1>
      </div>
    </div>
  );
}
