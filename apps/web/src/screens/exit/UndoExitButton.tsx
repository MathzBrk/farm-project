import { useState } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { tagLabel } from '@/herd/animal-labels';
import type { AnimalView } from '@/herd/animal-view';
import { ownerOfTag } from '@/herd/ear-tag';
import { NOT_SAVED_MESSAGE } from '@/herd/error-messages';
import { useHerd } from '@/herd/herd-context';

/** Brings back an animal whose exit was recorded by mistake. */
export function UndoExitButton({ animal }: { readonly animal: AnimalView }) {
  const { animals, record } = useHerd();
  const [isSaving, setIsSaving] = useState(false);
  const undo = async () => {
    const back = animal.records.animal;
    if (back.exit === null) return;
    // Another animal may have got the tag since. Then this one comes back without it.
    const owner =
      back.earTag !== null &&
      ownerOfTag(
        animals.map(({ records }) => records.animal),
        back.earTag,
      );
    setIsSaving(true);
    const { registeredAt: exitRegisteredAt } = back.exit;
    const problem = await record([
      { type: 'undoExit', data: { animalId: animal.id, exitRegisteredAt } },
    ]);
    setIsSaving(false);
    if (problem === 'NOT_SAVED') toast.error(NOT_SAVED_MESSAGE);
    if (problem !== null) return;
    toast.success(
      owner
        ? `Voltou para o rebanho, mas sem o brinco: o ${tagLabel(back)} já está em outro animal`
        : 'Pronto, voltou para o rebanho',
    );
  };
  return (
    <Button
      variant="ghost"
      size="text"
      disabled={isSaving}
      onClick={() => {
        void undo();
      }}
      className="self-start text-md underline underline-offset-2"
    >
      Foi engano? Desfazer
    </Button>
  );
}
