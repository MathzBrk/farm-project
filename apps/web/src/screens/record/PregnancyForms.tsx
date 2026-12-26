import { useState } from 'react';

import { newId } from '@/lib/new-id';

import { DayForm } from './DayForm';
import { useFormAnimal } from './use-recording';

/** "Ficou prenhe": the last insemination took. */
export function PregnancyForm() {
  const { id: cowId, breeding } = useFormAnimal();
  const [pregnancyId] = useState(newId);
  // Opened by its address for a cow that is not waiting, there is no insemination to point to.
  const inseminationId = breeding.type === 'inseminated' ? breeding.insemination.id : '';
  return (
    <DayForm
      title="Ficou prenhe"
      photo="optional"
      operationOn={(confirmedOn) => ({
        type: 'registerPregnancy',
        data: { pregnancyId, cowId, inseminationId, confirmedOn },
      })}
    />
  );
}

/** "Perdeu a cria": the cow is open again. */
export function PregnancyLossForm() {
  const { id: cowId, breeding } = useFormAnimal();
  const [pregnancyLossId] = useState(newId);
  const pregnancyId = breeding.type === 'pregnant' ? breeding.pregnancy.id : '';
  return (
    <DayForm
      title="Perdeu a cria"
      photo="none"
      operationOn={(occurredOn) => ({
        type: 'registerPregnancyLoss',
        data: { pregnancyLossId, cowId, pregnancyId, occurredOn },
      })}
    />
  );
}
