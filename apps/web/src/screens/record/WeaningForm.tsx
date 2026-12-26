import { useState } from 'react';

import { newId } from '@/lib/new-id';

import { DayForm } from './DayForm';
import { useFormAnimal } from './use-recording';

/** "Desmamou", about the calf, whether it was opened from its profile or from its mother's. */
export function WeaningForm() {
  const { id: calfId } = useFormAnimal();
  const [weaningId] = useState(newId);
  return (
    <DayForm
      title="Desmamou"
      photo="optional"
      operationOn={(occurredOn) => ({
        type: 'registerWeaning',
        data: { weaningId, calfId, occurredOn },
      })}
    />
  );
}
