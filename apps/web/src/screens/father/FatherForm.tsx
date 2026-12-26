import { useState } from 'react';

import { FormScreen } from '@/components/FormScreen';
import { SemenField } from '@/components/SemenField';
import { animalMention, semenLabel } from '@/herd/animal-labels';
import { useHerd } from '@/herd/herd-context';
import type { HerdOperation } from '@/herd/operations';
import { useFormAnimal, useRecording } from '@/screens/record/use-recording';

/** "Adicionar pai", for an animal whose father was not known at its birth. */
export function FatherForm() {
  const animal = useFormAnimal();
  const { animals } = useHerd();
  const [semen, setSemen] = useState<string | null | undefined>();
  const { mother, records } = animal;
  const motherView = animals.find(({ id }) => id === mother?.id);
  const calving = motherView?.records.calvings.find(({ id }) => id === records.animal.calvingId);

  const operationsOrMissing = (): readonly HerdOperation[] | string => {
    if (!semen) return 'Escolha o sêmen';
    // The father lives in the insemination, so the calves born together get it too.
    const inseminationId = calving?.inseminationId;
    if (inseminationId) {
      return [{ type: 'correctInseminationFather', data: { inseminationId, fatherName: semen } }];
    }
    const born = calving ? (motherView?.records.offspring ?? []) : [];
    const twins = born.filter(
      ({ animal: calf }) =>
        calf.id !== animal.id && calf.calvingId === calving?.id && calf.fatherName === null,
    );
    return [animal.id, ...twins.map((twin) => twin.animal.id)].map((animalId) => ({
      type: 'updateAnimal' as const,
      data: { animalId, changes: { fatherName: semen } },
    }));
  };
  const recording = useRecording(animal, {
    operations: operationsOrMissing(),
    message: `Pai anotado: ${semenLabel(semen ?? null)}`,
  });

  return (
    <FormScreen animal={animal} title="Quem é o pai?" {...recording}>
      <SemenField
        legend={
          mother
            ? `Escolha o sêmen usado na mãe, ${animalMention(mother, null)}.`
            : 'Escolha o sêmen.'
        }
        mustKnow
        value={semen}
        onChange={setSemen}
      />
    </FormScreen>
  );
}
