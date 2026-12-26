import type { ExitDetails, LocalDate } from '@family-herd/domain/herd';
import { useState } from 'react';

import { type Choice, ChoiceGroup } from '@/components/ChoiceGroup';
import { DayField } from '@/components/DayField';
import { FormScreen } from '@/components/FormScreen';
import { TextField } from '@/components/TextField';
import { tagLabel } from '@/herd/animal-labels';
import { exitLabel } from '@/herd/exit-labels';
import { useHerd } from '@/herd/herd-context';
import { centsOf } from '@/herd/money';
import type { HerdOperation } from '@/herd/operations';
import { useFormAnimal, useRecording } from '@/screens/record/use-recording';

type Reason = ExitDetails['reason'];

const REASONS: readonly Choice<Reason>[] = [
  { value: 'sold', label: 'Vendeu' },
  { value: 'died', label: 'Morreu' },
];

/** "Vendeu ou morreu". Everything but what happened and the day can be left blank. */
export function ExitForm() {
  const animal = useFormAnimal();
  const { today } = useHerd();
  const [reason, setReason] = useState<Reason | null>(null);
  const [day, setDay] = useState<LocalDate | null>(today);
  const [price, setPrice] = useState('');
  const [buyer, setBuyer] = useState('');
  const [deathCause, setDeathCause] = useState('');
  const { sex } = animal.records.animal;

  const operationsOrMissing = (): readonly HerdOperation[] | string => {
    if (reason === null) return 'Escolha vendeu ou morreu';
    if (day === null) return 'Escolha o dia';
    const exit = { animalId: animal.id, leftOn: day };
    if (reason === 'died') return [{ type: 'registerExit', data: { ...exit, reason, deathCause } }];
    const salePriceInCents = centsOf(price);
    if (salePriceInCents === undefined) return 'Escreva o preço só com números';
    return [{ type: 'registerExit', data: { ...exit, reason, salePriceInCents, buyer } }];
  };
  const happened = reason && exitLabel({ reason }, sex).toLowerCase();
  const recording = useRecording(animal, {
    operations: operationsOrMissing(),
    message: `Anotado: ${animal.label} ${reason === 'sold' ? 'foi ' : ''}${happened ?? ''}`,
  });

  return (
    <FormScreen
      animal={animal}
      caption={`${animal.label} · ${tagLabel(animal.records.animal)}`}
      title="Saiu da fazenda"
      {...recording}
    >
      <ChoiceGroup
        legend="O que aconteceu?"
        choices={REASONS}
        value={reason}
        onChange={setReason}
        columns={2}
      />
      {reason && <DayField legend="Quando?" value={day} onChange={setDay} />}
      {reason === 'sold' && (
        <>
          <TextField
            label="Por quanto?"
            hint="se quiser anotar"
            prefix="R$"
            placeholder="0"
            inputMode="decimal"
            value={price}
            onChange={setPrice}
          />
          <TextField
            label="Para quem?"
            hint="se quiser anotar"
            placeholder="Nome de quem comprou"
            value={buyer}
            onChange={setBuyer}
          />
        </>
      )}
      {reason === 'died' && (
        <TextField
          label="Do que morreu?"
          hint="se souber"
          placeholder="Pode deixar em branco"
          value={deathCause}
          onChange={setDeathCause}
        />
      )}
    </FormScreen>
  );
}
