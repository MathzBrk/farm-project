import type { LocalDate } from '@family-herd/domain/herd';
import { useOutletContext } from 'react-router';

import type { ChosenPhoto } from '@/components/PhotoField';
import type { AnimalView } from '@/herd/animal-view';
import { ERROR_MESSAGES } from '@/herd/error-messages';
import { useHerd } from '@/herd/herd-context';
import type { HerdOperation } from '@/herd/operations';
import type { PhotoFiles } from '@/lib/reduce-image';
import { useGoBack } from '@/lib/use-go-back';

import { useSave } from './use-save';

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
  const { operations, photos, message, nextScreenSaysIt, leave } = saving;
  const { check, record } = useHerd();
  const photoKey = photos.map(({ photo }) => photo.id).join();
  const { isBusy, isTooLarge, save } = useSave({ photoKey, message, nextScreenSaysIt, leave });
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
  const refusal = check(all);
  const problem = all.some(hasWrongYear)
    ? 'Confira o ano dessa data'
    : refusal && ERROR_MESSAGES[refusal];
  const saveWithoutPhoto =
    operations.length === 0
      ? null
      : () => void save(() => record(operations, new Map<string, PhotoFiles>()));
  return {
    isBusy,
    problem,
    // An answer changed since then may be wrong, and saving without the photo has no other check.
    noSpace:
      isTooLarge && problem === null ? { photoCount: photos.length, saveWithoutPhoto } : null,
    onSave: () => {
      const files = new Map(photos.map(({ photo }) => [photo.id, photo.files]));
      void save(() => record(all, files));
    },
  };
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
