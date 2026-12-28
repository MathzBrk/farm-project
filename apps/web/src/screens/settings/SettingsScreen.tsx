import { useRef } from 'react';

import { MemberInitial } from '@/components/MemberInitial';
import { animalCount } from '@/herd/animal-labels';
import { isOnFarm } from '@/herd/animal-view';
import { useHerd } from '@/herd/herd-context';

import { Notices } from './Notices';
import { SendingCard } from './SendingCard';

/** "Ajustes": the farm, who uses the app and whether the family already has the records. */
export function SettingsScreen() {
  const { farm, animals, members, member } = useHerd();
  const title = useRef<HTMLHeadingElement>(null);
  const onFarm = animals.filter(isOnFarm);
  return (
    <div className="flex flex-col gap-4.5 px-5 pt-6 pb-7">
      <h1 ref={title} tabIndex={-1} className="text-7xl font-bold tracking-tight outline-none">
        Ajustes
      </h1>
      <Notices screenTitle={title} />
      <SendingCard />
      <section className="flex flex-col gap-1.5 rounded-lg border p-4">
        <h2 className="text-3xl font-semibold">{farm.name}</h2>
        <p className="text-lg text-muted-foreground">
          {animalCount(onFarm.length)} ·{' '}
          {members.length === 1 ? '1 pessoa usando' : `${String(members.length)} pessoas usando`}
        </p>
      </section>
      <section>
        <h2 className="mb-2 text-xl font-semibold">Quem usa</h2>
        <ul>
          {members.map(({ id, name }) => (
            <li key={id} className="flex min-h-14 items-center gap-3 text-2xl font-semibold">
              <MemberInitial name={name} isCurrent={id === member.id} className="size-11 text-lg" />
              <p>
                {name}
                {id === member.id && (
                  <span className="font-normal text-muted-foreground"> (este celular)</span>
                )}
              </p>
            </li>
          ))}
        </ul>
        <p className="pt-2 text-muted-foreground">O nome fica em cada anotação.</p>
      </section>
    </div>
  );
}
