import type { LocalDate } from '@family-herd/domain/herd';
import { useState } from 'react';

import { DayField } from '@/components/DayField';
import { FormScreen } from '@/components/FormScreen';
import { type ChosenPhoto, PhotoField } from '@/components/PhotoField';
import { useHerd } from '@/herd/herd-context';
import type { HerdOperation } from '@/herd/operations';

import { useFormAnimal, useRecording } from './use-recording';

interface DayFormProps {
  readonly title: string;
  /** What to record on the chosen day. Nothing, when the form is only for a photo. */
  readonly operationOn?: (day: LocalDate) => HerdOperation;
  readonly photo: 'required' | 'optional' | 'none';
}

/** A form that only asks the day and, for most events, a photo. */
export function DayForm({ title, operationOn, photo: asksPhoto }: DayFormProps) {
  const animal = useFormAnimal();
  const { today } = useHerd();
  const [day, setDay] = useState<LocalDate | null>(today);
  const [photo, setPhoto] = useState<ChosenPhoto | null>(null);

  // When the form is only for a photo, the day asked is the one of the photo.
  const takenOn = ({ isFromCamera }: ChosenPhoto, answer: LocalDate) =>
    operationOn && isFromCamera ? today : answer;
  const operationsOrMissing = (): readonly HerdOperation[] | string => {
    if (day === null) return 'Escolha o dia';
    if (asksPhoto === 'required' && photo === null) return 'Escolha a foto';
    return operationOn ? [operationOn(day)] : [];
  };
  const recording = useRecording(animal, {
    operations: operationsOrMissing(),
    photo: photo && day !== null ? { photo, takenOn: takenOn(photo, day) } : null,
    message: `Salvo: ${title.toLowerCase()}`,
  });

  return (
    <FormScreen animal={animal} title={title} {...recording}>
      <DayField legend="Quando?" value={day} onChange={setDay} />
      {asksPhoto !== 'none' && (
        <PhotoField
          legend={asksPhoto === 'required' ? 'Qual foto?' : 'Foto (se quiser)'}
          value={photo}
          onChange={setPhoto}
        />
      )}
    </FormScreen>
  );
}
