import type { LocalDate } from '@family-herd/domain/herd';
import { type ReactNode, useState } from 'react';

import { DateField } from '@/components/DateField';
import { FormScreen } from '@/components/FormScreen';
import { fullDate } from '@/herd/dates';
import type { HerdOperation } from '@/herd/operations';
import { useFormAnimal, useRecording } from '@/screens/record/use-recording';

interface NotebookFormProps {
  readonly title: string;
  /** What to record on the date of the notebook, or a sentence about what is missing. */
  readonly answersOn: (day: LocalDate) => readonly HerdOperation[] | string;
  /** The other questions. Some depend on the date. */
  readonly children?: (day: LocalDate | null) => ReactNode;
}

/** An old event, on the date written in the notebook. */
export function NotebookForm({ title, answersOn, children }: NotebookFormProps) {
  const animal = useFormAnimal();
  const [day, setDay] = useState<LocalDate | null>(null);
  const recording = useRecording(animal, {
    operations: day === null ? 'Escolha a data' : answersOn(day),
    message: `Anotado: ${title.toLowerCase()} em ${day === null ? '' : fullDate(day)}`,
  });
  return (
    <FormScreen
      animal={animal}
      caption={`${animal.label} · do caderno`}
      title={title}
      {...recording}
    >
      <DateField label="Quando?" value={day} onChange={setDay} />
      {children?.(day)}
    </FormScreen>
  );
}
