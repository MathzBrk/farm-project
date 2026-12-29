import { useState } from 'react';

import { FormScreen } from '@/components/FormScreen';
import { type ChosenPhoto, PhotoField } from '@/components/PhotoField';
import { useHerd } from '@/herd/herd-context';
import { useGoBack } from '@/lib/use-go-back';
import { useSave } from '@/screens/record/use-save';

/** Changes the photo at the top of the home screen, for the whole family. */
export function FarmPhotoForm() {
  const { farm, setFarmCover } = useHerd();
  const [photo, setPhoto] = useState<ChosenPhoto | null>(null);
  const close = useGoBack('/settings');
  const { isBusy, isTooLarge, save } = useSave({
    photoKey: photo?.id ?? '',
    message: 'Salvo: foto da fazenda',
    leave: close,
  });
  return (
    <FormScreen
      caption={farm.name}
      title="Foto da fazenda"
      onClose={close}
      isBusy={isBusy}
      problem={photo ? null : 'Escolha a foto'}
      noSpace={isTooLarge ? { photoCount: 1, saveWithoutPhoto: null } : null}
      onSave={() => {
        if (photo && !isBusy) void save(() => setFarmCover(photo.id, photo.files));
      }}
    >
      <PhotoField legend="Qual foto?" value={photo} onChange={setPhoto} />
    </FormScreen>
  );
}
