import type { LocalDate } from '@family-herd/domain/herd';
import { useEffect, useRef, useState } from 'react';
import { useOutletContext } from 'react-router';
import { toast } from 'sonner';

import type { ChosenPhoto } from '@/components/PhotoField';
import type { AnimalView } from '@/herd/animal-view';
import { ERROR_MESSAGES, NO_SPACE_MESSAGE, NOT_SAVED_MESSAGE } from '@/herd/error-messages';
import { useHerd } from '@/herd/herd-context';
import type { HerdOperation } from '@/herd/operations';
import type { PhotoFiles } from '@/lib/reduce-image';
import { useGoBack } from '@/lib/use-go-back';

/** The animal of a form, found by the route `AnimalForms` above it. */
export const useFormAnimal = () => useOutletContext<AnimalView>();

interface Saving {
  /** What to save, or a sentence about the answer that is missing. */
  readonly operations: readonly HerdOperation[] | string;
  readonly photos: readonly {
    readonly photo: ChosenPhoto;
    readonly animalId: string;
    readonly takenOn: LocalDate;
  }[];
  /** Shown after saving. */
  readonly message: string;
  /** The next screen already says it: the message is only for who left before the end. */
  readonly nextScreenSaysIt?: boolean;
  /** Where to go after saving, unless the person already left the form. */
  readonly leave: () => void;
}

/** Why the answers of a form cannot be saved yet, and how to save them with their photos. */
export function useSaving(saving: Saving) {
  const { operations, photos, message, nextScreenSaysIt = false, leave } = saving;
  const { check, record } = useHerd();
  const [isBusy, setIsBusy] = useState(false);
  const isOnScreen = useIsOnScreen();
  const photoIds = photos.map(({ photo }) => photo.id).join();
  /** Which photos did not fit. Others may, so choosing another one takes the message away. */
  const [tooLarge, setTooLarge] = useState<string | null>(null);
  // While it saves, and until the screen changes, a second tap must not record it again.
  if (isBusy) return { isBusy, problem: null, noSpace: null, onSave: () => undefined };
  if (typeof operations === 'string') {
    return { isBusy, problem: operations, noSpace: null, onSave: () => undefined };
  }
  const all: readonly HerdOperation[] = [
    ...operations,
    ...photos.map(({ photo, animalId, takenOn }) => ({
      type: 'registerPhoto' as const,
      data: { photoId: photo.id, animalId, takenOn },
    })),
  ];
  const save = async (toRecord: typeof all, files: ReadonlyMap<string, PhotoFiles>) => {
    setIsBusy(true);
    setTooLarge(null);
    const problem = await record(toRecord, files);
    if (problem === null) {
      if (!nextScreenSaysIt || !isOnScreen.current) toast.success(message);
      if (isOnScreen.current) leave();
      return;
    }
    setIsBusy(false);
    if (problem === 'NO_SPACE_FOR_PHOTO') {
      setTooLarge(photoIds);
      // The form says it, to who is still there.
      if (!isOnScreen.current) toast.error(NO_SPACE_MESSAGE);
    }
    if (problem === 'NOT_SAVED') toast.error(NOT_SAVED_MESSAGE);
  };
  const refusal = check(all);
  const problem = all.some(hasWrongYear)
    ? 'Confira o ano dessa data'
    : refusal && ERROR_MESSAGES[refusal];
  const saveWithoutPhoto =
    operations.length === 0 ? null : () => void save(operations, new Map<string, PhotoFiles>());
  return {
    isBusy,
    problem,
    // An answer changed since then may be wrong, and saving without the photo has no other check.
    noSpace:
      tooLarge === photoIds && problem === null
        ? { photoCount: photos.length, saveWithoutPhoto }
        : null,
    onSave: () => {
      void save(all, new Map(photos.map(({ photo }) => [photo.id, photo.files])));
    },
  };
}

/** The phone can still be saving when the person goes back to another screen. */
function useIsOnScreen() {
  const isOnScreen = useRef(false);
  useEffect(() => {
    isOnScreen.current = true;
    return () => {
      isOnScreen.current = false;
    };
  }, []);
  return isOnScreen;
}

/** A year typed halfway, such as 0026. The server would refuse it. */
const hasWrongYear = ({ data }: HerdOperation) =>
  Object.values(data).some(
    (value: unknown) =>
      typeof value === 'string' &&
      /^\d{4,6}-\d{2}-\d{2}$/.test(value) &&
      (value < '1900' || value.length > 10),
  );

interface Recording {
  readonly operations: Saving['operations'];
  /** Saved together with the event, when the person took one. */
  readonly photo?: { readonly photo: ChosenPhoto; readonly takenOn: LocalDate } | null;
  readonly message: string;
}

/** What a form about an animal needs around its questions. Leaving it goes back to the profile. */
export function useRecording(animal: AnimalView, { operations, photo, message }: Recording) {
  const close = useGoBack(`/animals/${animal.id}`);
  const saving = useSaving({
    operations,
    photos: photo ? [{ ...photo, animalId: animal.id }] : [],
    message,
    leave: close,
  });
  return { ...saving, onClose: close };
}
