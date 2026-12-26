import type { Sex } from '@family-herd/domain/herd';
import { useState } from 'react';

import { type Choice, ChoiceGroup } from '@/components/ChoiceGroup';
import { TextField } from '@/components/TextField';
import { birthOperation, calvingOn, calvingWith } from '@/herd/birth-operation';
import { newId } from '@/lib/new-id';
import { useFormAnimal } from '@/screens/record/use-recording';

import { NotebookForm } from './NotebookForm';

const WHERE: readonly Choice<'here' | 'left'>[] = [
  { value: 'here', label: 'Sim, ainda está aqui' },
  { value: 'left', label: 'Não, foi vendida ou morreu' },
];

const SEXES: readonly Choice<Sex>[] = [
  { value: 'F', label: 'Fêmea' },
  { value: 'M', label: 'Macho' },
];

/** "Deu cria": the calf joins the herd only if it is still here. */
export function NotebookCalving() {
  const { records } = useFormAnimal();
  const [ids] = useState(() => ({ calvingId: newId(), calfId: newId() }));
  const [where, setWhere] = useState<'here' | 'left'>('here');
  const [sex, setSex] = useState<Sex | null>(null);
  const [name, setName] = useState('');
  return (
    <NotebookForm
      title="Deu cria"
      answersOn={(day) => {
        if (where === 'left') {
          if (calvingOn(records, day)) return 'Esse parto já foi anotado';
          return [calvingWith(records, [], day, ids.calvingId)];
        }
        if (sex === null) return 'Escolha fêmea ou macho';
        const { breed } = records.animal;
        const calf = { animalId: ids.calfId, name, earTag: null, sex, breed };
        return [birthOperation(records, calf, day, ids.calvingId)];
      }}
    >
      {() => (
        <>
          <ChoiceGroup
            legend="A cria ainda está na fazenda?"
            choices={WHERE}
            value={where}
            onChange={setWhere}
            columns={1}
          />
          {where === 'here' && (
            <>
              <ChoiceGroup
                legend="Nasceu fêmea ou macho?"
                choices={SEXES}
                value={sex}
                onChange={setSex}
                columns={2}
              />
              <TextField
                label="Nome da cria"
                hint="se tinha"
                placeholder="Pode deixar em branco"
                value={name}
                onChange={setName}
              />
            </>
          )}
        </>
      )}
    </NotebookForm>
  );
}
