import type { LocalDate } from '@family-herd/domain/herd';
import { useState } from 'react';

import { DayField } from '@/components/DayField';
import { FormScreen } from '@/components/FormScreen';
import { useHerd } from '@/herd/herd-context';
import type { HerdOperation } from '@/herd/operations';

import { useFormAnimal, useRecording } from './use-recording';

interface DayFormProps {
  readonly title: string;
  /** What to record on the chosen day. */
  readonly operationOn: (day: LocalDate) => HerdOperation;
}

/** A form that only asks the day. */
export function DayForm({ title, operationOn }: DayFormProps) {
  const animal = useFormAnimal();
  const { today } = useHerd();
  const [day, setDay] = useState<LocalDate | null>(today);
  const recording = useRecording(animal, {
    operations: day === null ? 'Escolha o dia' : [operationOn(day)],
    message: `Salvo: ${title.toLowerCase()}`,
  });
  return (
    <FormScreen animal={animal} title={title} {...recording}>
      <DayField legend="Quando?" value={day} onChange={setDay} />
    </FormScreen>
  );
}
