import { useState } from 'react';

import { FormScreen } from '@/components/FormScreen';
import { TextField } from '@/components/TextField';
import { useHerd } from '@/herd/herd-context';
import { useGoBack } from '@/lib/use-go-back';
import { useSaving } from '@/screens/record/use-recording';

/** Changes the name of the farm, for the whole family. */
export function FarmNameForm() {
  const { farm } = useHerd();
  // Another phone may change the name while this form is open.
  const [before] = useState(farm.name);
  const [typed, setTyped] = useState(before);
  const name = typed.trim();
  const close = useGoBack('/settings');
  const isNew = name !== '' && name !== before;
  const saving = useSaving({
    operations: isNew ? [{ type: 'renameFarm', data: { name } }] : 'Escreva o nome novo',
    photos: [],
    message: 'Salvo: nome da fazenda',
    leave: close,
  });
  return (
    <FormScreen caption={before} title="Nome da fazenda" onClose={close} {...saving}>
      <TextField label="Qual é o nome?" autoCapitalize="words" value={typed} onChange={setTyped} />
    </FormScreen>
  );
}
