import type { LocalDate } from '@family-herd/domain/herd';
import { useState } from 'react';

import { DayField } from '@/components/DayField';
import { FormScreen } from '@/components/FormScreen';
import { SemenField } from '@/components/SemenField';
import { useHerd } from '@/herd/herd-context';
import type { HerdOperation } from '@/herd/operations';
import { newId } from '@/lib/new-id';

import { useFormAnimal, useRecording } from './use-recording';

export function InseminationForm() {
  const animal = useFormAnimal();
  const { today, semenNames } = useHerd();
  const [inseminationId] = useState(newId);
  const [day, setDay] = useState<LocalDate | null>(today);
  const [semen, setSemen] = useState<string | null | undefined>(semenNames[0]);

  const operationsOrMissing = (): readonly HerdOperation[] | string => {
    if (day === null) return 'Escolha o dia';
    if (semen === undefined) return 'Escolha o sêmen';
    const data = { inseminationId, cowId: animal.id, fatherName: semen, occurredOn: day };
    return [{ type: 'registerInsemination', data }];
  };
  const recording = useRecording(animal, {
    operations: operationsOrMissing(),
    message: 'Salvo: inseminação',
  });

  return (
    <FormScreen animal={animal} title="Inseminação" {...recording}>
      <DayField legend="Quando?" value={day} onChange={setDay} />
      <SemenField legend="Qual sêmen?" value={semen} onChange={setSemen} />
    </FormScreen>
  );
}
