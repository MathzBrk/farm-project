import { X } from 'lucide-react';
import { useEffect } from 'react';
import { useParams } from 'react-router';

import { Button } from '@/components/ui/button';
import type { AnimalView } from '@/herd/animal-view';
import { fullDate } from '@/herd/dates';
import { useHerd } from '@/herd/herd-context';
import { missingText } from '@/herd/missing-text';
import { useGoBack } from '@/lib/use-go-back';
import { NotFoundScreen } from '@/screens/not-found/NotFoundScreen';
import { useFormAnimal, useSaving } from '@/screens/record/use-recording';

import { PhotoActions } from './PhotoActions';
import { ZoomablePhoto } from './ZoomablePhoto';

/** One photo of an animal in full screen. A default export, because it is loaded apart. */
export default function PhotoScreen() {
  const animal = useFormAnimal();
  const { photoId = '' } = useParams();
  const { memberName } = useHerd();
  const close = useGoBack(`/animals/${animal.id}`);
  useEscape(close);
  const { isBusy, isChosenCover, changeCover, deletePhoto } = useChanges(animal, photoId, close);
  const view = animal.photos.find(({ photo }) => photo.id === photoId);
  if (!view) {
    // Just deleted: the profile is about to appear.
    if (isBusy) return <main className="min-h-dvh bg-foreground" />;
    return <NotFoundScreen>Não achamos esta foto.</NotFoundScreen>;
  }

  const { photo, small, missing } = view;
  const author = memberName(photo.registeredBy);
  const date = fullDate(photo.takenOn);
  return (
    <main className="flex h-dvh flex-col overflow-y-auto bg-foreground text-background">
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-2 px-5 py-3">
        <div>
          <h1 className="text-xl font-semibold">{date}</h1>
          <p>registrado por {author}</p>
        </div>
        <Button variant="outline" size="lg" onClick={close} className="px-5 text-foreground">
          <X aria-hidden />
          Fechar
        </Button>
      </header>
      <div className="min-h-60 flex-1">
        {small === null ? (
          <p className="p-5 text-center text-xl">{missingText(missing, author)}</p>
        ) : (
          <ZoomablePhoto
            key={photo.id}
            photo={{ photoId: photo.id, small }}
            alt={`Foto de ${animal.label} em ${date}`}
          />
        )}
      </div>
      <PhotoActions
        isChosenCover={isChosenCover}
        isBusy={isBusy}
        onChangeCover={changeCover}
        onDelete={deletePhoto}
      />
    </main>
  );
}

/** Each change leaves the screen when it is saved, so the profile shows what it did. */
function useChanges(animal: AnimalView, photoId: string, leave: () => void) {
  const isChosenCover = animal.records.animal.coverPhotoId === photoId;
  const cover = useSaving({
    operations: [
      {
        type: 'setCoverPhoto',
        data: { animalId: animal.id, photoId: isChosenCover ? null : photoId },
      },
    ],
    photos: [],
    message: 'Foto principal trocada',
    leave,
  });
  const deletion = useSaving({
    operations: [{ type: 'voidRecord', data: { recordType: 'photo', recordId: photoId } }],
    photos: [],
    message: 'Foto apagada',
    leave,
  });
  return {
    isChosenCover,
    isBusy: cover.isBusy || deletion.isBusy,
    changeCover: cover.onSave,
    deletePhoto: deletion.onSave,
  };
}

function useEscape(onEscape: () => void) {
  useEffect(() => {
    const listen = (event: KeyboardEvent) => {
      // The question about deleting takes the key for itself.
      if (event.key === 'Escape' && !event.defaultPrevented) onEscape();
    };
    document.addEventListener('keydown', listen);
    return () => {
      document.removeEventListener('keydown', listen);
    };
  }, [onEscape]);
}
