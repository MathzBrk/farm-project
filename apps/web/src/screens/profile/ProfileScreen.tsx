import { useEffect } from 'react';
import { Link, useParams } from 'react-router';

import { AnimalPhoto } from '@/components/AnimalPhoto';
import { BackButton } from '@/components/BackButton';
import { CowDrawing } from '@/components/CowDrawing';
import { Badge } from '@/components/ui/badge';
import { animalDescription, tagLabel } from '@/herd/animal-labels';
import type { AnimalView } from '@/herd/animal-view';
import { useHerd } from '@/herd/herd-context';
import { NotFoundScreen } from '@/screens/not-found/NotFoundScreen';

import { ExitNotice } from './ExitNotice';
import { ProfileActions } from './ProfileActions';
import { ProfileTabs } from './ProfileTabs';

export function ProfileScreen() {
  const { animalId } = useParams();
  const { animals } = useHerd();
  const animal = animals.find(({ id }) => id === animalId);
  if (!animal) return <NotFoundScreen>Não achamos este animal.</NotFoundScreen>;
  return <Profile animal={animal} />;
}

function Profile({ animal }: { readonly animal: AnimalView }) {
  const { today, markOpened } = useHerd();
  const { id, records, label, stateLabel, cover } = animal;
  const { exit } = records.animal;
  const photoLook = 'h-52.5 w-full rounded-2xl object-cover';

  useEffect(() => {
    markOpened(id);
  }, [id, markOpened]);

  return (
    <div className="flex flex-col gap-4.5 px-5 pt-2.5 pb-7">
      <div className="flex items-center justify-between">
        <BackButton fallback="/animals">Voltar</BackButton>
        <Badge variant="outline">{tagLabel(records.animal)}</Badge>
      </div>
      {cover ? (
        <Link
          to={`/animals/${id}/photos/${cover.photoId}`}
          className="rounded-2xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <AnimalPhoto
            key={cover.photoId}
            photo={cover}
            alt={`Foto de ${label}`}
            className={photoLook}
          />
        </Link>
      ) : (
        <CowDrawing
          role="img"
          aria-label={
            animal.photos.length === 0 ? 'Sem foto ainda' : 'A foto ainda não chegou neste celular'
          }
          className={photoLook}
        />
      )}
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-8xl font-bold tracking-tight">{label}</h1>
          <Badge variant={exit ? 'left' : 'primary'}>{stateLabel}</Badge>
        </div>
        <p className="text-muted-foreground">{animalDescription(records.animal, today)}</p>
      </div>
      {exit && <ExitNotice animal={animal} exit={exit} />}
      <ProfileActions animal={animal} />
      <ProfileTabs animal={animal} />
    </div>
  );
}
