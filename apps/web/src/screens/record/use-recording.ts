import type { LocalDate } from '@family-herd/domain/herd';
import { useState } from 'react';
import { useOutletContext } from 'react-router';
import { toast } from 'sonner';

import type { AnimalView } from '@/herd/animal-view';
import { ERROR_MESSAGES } from '@/herd/error-messages';
import { useHerd } from '@/herd/herd-context';
import type { HerdOperation } from '@/herd/operations';
import { newId } from '@/lib/new-id';
import { useGoBack } from '@/lib/use-go-back';

/** The animal of a form, found by the route `AnimalForms` above it. */
export const useFormAnimal = () => useOutletContext<AnimalView>();

interface Answers {
  /** What to save, or a sentence about the answer that is missing. */
  readonly operations: readonly HerdOperation[] | string;
  /** Saved together with the event, when the person took one. */
  readonly photo?: { readonly file: File; readonly takenOn: LocalDate } | null;
  /** Shown after saving. */
  readonly message: string;
}

/** What a form about an animal needs around its questions. Leaving it goes back to the profile. */
export function useRecording(animal: AnimalView, { operations, photo, message }: Answers) {
  const { check, record } = useHerd();
  const [photoId] = useState(newId);
  const close = useGoBack(`/animals/${animal.id}`);
  const missing = typeof operations === 'string' ? operations : null;
  const answered: readonly HerdOperation[] = typeof operations === 'string' ? [] : operations;
  const photoData = photo && { photoId, animalId: animal.id, takenOn: photo.takenOn };
  const all: readonly HerdOperation[] = photoData
    ? [...answered, { type: 'registerPhoto', data: photoData }]
    : answered;
  const refusal = check(all);
  return {
    onClose: close,
    problem: missing ?? (refusal && ERROR_MESSAGES[refusal]),
    onSave: () => {
      if (record(all, new Map(photo ? [[photoId, photo.file]] : [])) !== null) return;
      toast.success(message);
      close();
    },
  };
}
