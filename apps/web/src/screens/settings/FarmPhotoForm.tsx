import { useState } from 'react';
import { toast } from 'sonner';

import { FormScreen } from '@/components/FormScreen';
import { type ChosenPhoto, PhotoField } from '@/components/PhotoField';
import { NO_SPACE_MESSAGE, NOT_SAVED_MESSAGE } from '@/herd/error-messages';
import { useHerd } from '@/herd/herd-context';
import { useGoBack } from '@/lib/use-go-back';
import { useIsOnScreen } from '@/lib/use-is-on-screen';

/** Changes the photo at the top of the home screen, for the whole family. */
export function FarmPhotoForm() {
  const { farm } = useHerd();
  const [photo, setPhoto] = useState<ChosenPhoto | null>(null);
  const close = useGoBack('/settings');
  const saving = useSavingCover(photo, close);
  return (
    <FormScreen caption={farm.name} title="Foto da fazenda" onClose={close} {...saving}>
      <PhotoField legend="Qual foto?" value={photo} onChange={setPhoto} />
    </FormScreen>
  );
}

/** As `useSaving`, for a photo that is not of an animal: there is no operation to check. */
function useSavingCover(photo: ChosenPhoto | null, leave: () => void) {
  const { setFarmCover } = useHerd();
  const [isBusy, setIsBusy] = useState(false);
  /** Which photo did not fit. Another one may, so choosing it takes the message away. */
  const [tooLarge, setTooLarge] = useState<string | null>(null);
  const isOnScreen = useIsOnScreen();
  const save = async ({ id, files }: ChosenPhoto) => {
    setIsBusy(true);
    setTooLarge(null);
    const problem = await setFarmCover(id, files);
    if (problem === null) {
      toast.success('Salvo: foto da fazenda');
      // Still busy until the screen changes, so a second tap does not save it again.
      if (isOnScreen.current) leave();
      return;
    }
    setIsBusy(false);
    if (problem === 'NOT_SAVED') toast.error(NOT_SAVED_MESSAGE);
    else if (isOnScreen.current) setTooLarge(id);
    else toast.error(NO_SPACE_MESSAGE);
  };
  return {
    isBusy,
    problem: photo ? null : 'Escolha a foto',
    noSpace:
      tooLarge !== null && tooLarge === photo?.id
        ? { photoCount: 1, saveWithoutPhoto: null }
        : null,
    onSave: () => {
      if (photo && !isBusy) void save(photo);
    },
  };
}
