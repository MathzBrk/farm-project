import type { LocalDate } from '@family-herd/domain/herd';
import { useState } from 'react';

import { DayField } from '@/components/DayField';
import { FormScreen } from '@/components/FormScreen';
import { type ChosenPhoto, PhotoField } from '@/components/PhotoField';
import { SemenField } from '@/components/SemenField';
import { isStillPregnant } from '@/herd/cycle';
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
  const [photo, setPhoto] = useState<ChosenPhoto | null>(null);

  const operationsOrMissing = (): readonly HerdOperation[] | string => {
    if (day === null) return 'Escolha o dia';
    if (semen === undefined) return 'Escolha o sêmen';
    const data = { inseminationId, cowId: animal.id, fatherName: semen, occurredOn: day };
    return [{ type: 'registerInsemination', data }];
  };
  const recording = useRecording(animal, {
    operations: operationsOrMissing(),
    photo: photo && day !== null ? { photo, takenOn: photo.isFromCamera ? today : day } : null,
    message: 'Salvo: inseminação',
  });

  return (
    <FormScreen animal={animal} title="Inseminação" {...recording}>
      <DayField legend="Quando?" value={day} onChange={setDay} />
      <SemenField legend="Qual sêmen?" value={semen} onChange={setSemen} />
      <PhotoField legend="Foto (se quiser)" value={photo} onChange={setPhoto} />
    </FormScreen>
  );
}

/** "Já está prenhe": nobody had written down the insemination, so both are recorded together. */
export function ExistingPregnancyForm() {
  const animal = useFormAnimal();
  const { today } = useHerd();
  const [ids] = useState(() => ({ inseminationId: newId(), pregnancyId: newId() }));
  const [inseminatedOn, setInseminatedOn] = useState<LocalDate | null>(null);
  // An old insemination: suggesting the latest semen would record a guess.
  const [semen, setSemen] = useState<string | null | undefined>();
  const [confirmedOn, setConfirmedOn] = useState<LocalDate | null>(today);

  const operationsOrMissing = (): readonly HerdOperation[] | string => {
    if (inseminatedOn === null) return 'Escolha o dia da inseminação';
    if (semen === undefined) return 'Escolha o sêmen';
    if (confirmedOn === null) return 'Escolha o dia em que viu';
    const cow = { cowId: animal.id, inseminationId: ids.inseminationId };
    return [
      {
        type: 'registerInsemination',
        data: { ...cow, fatherName: semen, occurredOn: inseminatedOn },
      },
      { type: 'registerPregnancy', data: { ...cow, pregnancyId: ids.pregnancyId, confirmedOn } },
    ];
  };
  const hasEnded =
    inseminatedOn !== null &&
    confirmedOn !== null &&
    inseminatedOn <= confirmedOn &&
    !isStillPregnant(animal.records, { inseminatedOn, confirmedOn }, today);
  const recording = useRecording(animal, {
    operations: hasEnded ? 'Ela já pariu ou perdeu a cria depois desse dia' : operationsOrMissing(),
    message: 'Salvo: já está prenhe',
  });

  return (
    <FormScreen animal={animal} title="Já está prenhe" {...recording}>
      <DayField legend="Quando foi inseminada?" value={inseminatedOn} onChange={setInseminatedOn} />
      <SemenField legend="Qual sêmen?" value={semen} onChange={setSemen} />
      <DayField
        legend="Quando viu que está prenhe?"
        value={confirmedOn}
        onChange={setConfirmedOn}
      />
    </FormScreen>
  );
}
