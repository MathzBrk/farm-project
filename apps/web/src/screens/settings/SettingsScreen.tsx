import { Camera, PencilLine } from 'lucide-react';
import { useRef } from 'react';
import { Link } from 'react-router';

import { FarmPhoto } from '@/components/FarmPhoto';
import { MemberInitial } from '@/components/MemberInitial';
import { Button } from '@/components/ui/button';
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
        <FarmPhoto alt="Foto da fazenda" className="mb-2 h-40 w-full rounded-lg object-cover" />
        <h2 className="text-3xl font-semibold wrap-anywhere">{farm.name}</h2>
        <p className="text-lg text-muted-foreground">
          {animalCount(onFarm.length)} ·{' '}
          {members.length === 1 ? '1 pessoa usando' : `${String(members.length)} pessoas usando`}
        </p>
        <Button asChild variant="outline" className="mt-2">
          <Link to="/settings/farm-photo">
            <Camera aria-hidden />
            Trocar foto da fazenda
          </Link>
        </Button>
        <Button asChild variant="outline" className="mt-1">
          <Link to="/settings/farm-name">
            <PencilLine aria-hidden />
            Trocar nome da fazenda
          </Link>
        </Button>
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
