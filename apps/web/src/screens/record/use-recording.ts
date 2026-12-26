import { useOutletContext } from 'react-router';
import { toast } from 'sonner';

import type { AnimalView } from '@/herd/animal-view';
import { ERROR_MESSAGES } from '@/herd/error-messages';
import { useHerd } from '@/herd/herd-context';
import type { HerdOperation } from '@/herd/operations';
import { useGoBack } from '@/lib/use-go-back';

/** The animal of a form, found by the route `AnimalForms` above it. */
export const useFormAnimal = () => useOutletContext<AnimalView>();

interface Answers {
  /** What to save, or a sentence about the answer that is missing. */
  readonly operations: readonly HerdOperation[] | string;
  /** Shown after saving. */
  readonly message: string;
}

/** What a form about an animal needs around its questions. Leaving it goes back to the profile. */
export function useRecording(animal: AnimalView, { operations, message }: Answers) {
  const { check, record } = useHerd();
  const close = useGoBack(`/animals/${animal.id}`);
  const refusal = typeof operations === 'string' ? null : check(operations);
  const missing = typeof operations === 'string' ? operations : null;
  return {
    onClose: close,
    problem: missing ?? (refusal && ERROR_MESSAGES[refusal]),
    onSave: () => {
      if (typeof operations === 'string' || record(operations) !== null) return;
      toast.success(message);
      close();
    },
  };
}
