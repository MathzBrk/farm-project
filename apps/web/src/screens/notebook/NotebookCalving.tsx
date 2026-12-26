import type { AnimalRecords, LocalDate, Sex } from '@family-herd/domain/herd';
import { useState } from 'react';

import { type Choice, ChoiceGroup } from '@/components/ChoiceGroup';
import { TextField } from '@/components/TextField';
import { animalMention } from '@/herd/animal-labels';
import { birthOperation, calvingOn, calvingWith } from '@/herd/birth-operation';
import { birthsOf } from '@/herd/births';
import type { HerdOperation } from '@/herd/operations';
import { newId } from '@/lib/new-id';
import { useFormAnimal } from '@/screens/record/use-recording';

import { NotebookForm } from './NotebookForm';

type Where = 'here' | 'left' | 'stillborn';

const WHERE: readonly Choice<Where>[] = [
  { value: 'here', label: 'Sim, ainda está aqui' },
  { value: 'left', label: 'Não, foi vendida ou morreu' },
  { value: 'stillborn', label: 'Nasceu morto' },
];

const SEXES: readonly Choice<Sex>[] = [
  { value: 'F', label: 'Fêmea' },
  { value: 'M', label: 'Macho' },
];

const SAME_DAY: readonly Choice<'twin' | 'same'>[] = [
  { value: 'twin', label: 'Sim, é outro' },
  { value: 'same', label: 'Não, é o mesmo' },
];

/** "Deu cria": the calf joins the herd only if it is still here. */
export function NotebookCalving() {
  const { records } = useFormAnimal();
  const [ids] = useState(() => ({ calvingId: newId(), calfId: newId() }));
  const [where, setWhere] = useState<Where>('here');
  const [sex, setSex] = useState<Sex | null>(null);
  const [name, setName] = useState('');
  const [sameDay, setSameDay] = useState<'twin' | 'same' | null>(null);

  const answersOn = (day: LocalDate): readonly HerdOperation[] | string => {
    if (where !== 'here') {
      if (calvingOn(records, day)) return ALREADY_THERE;
      const stillbornCount = where === 'stillborn' ? 1 : 0;
      return [calvingWith(records, { calves: [], stillbornCount }, day, ids.calvingId)];
    }
    if (bornOn(records, day).length > 0 && sameDay !== 'twin') {
      return sameDay === 'same' ? ALREADY_THERE : 'Diga se é outro bezerro';
    }
    if (sex === null) return 'Escolha fêmea ou macho';
    const { breed } = records.animal;
    const calf = { animalId: ids.calfId, name, earTag: null, sex, breed };
    return [birthOperation(records, calf, day, ids.calvingId)];
  };
  return (
    <NotebookForm title="Deu cria" answersOn={answersOn}>
      {(day) => (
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
              <SameDayQuestion
                calves={day === null ? [] : bornOn(records, day)}
                value={sameDay}
                onChange={setSameDay}
              />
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

const ALREADY_THERE = 'Esse parto já foi anotado';

/** The calves already recorded on this day, each one as in a sentence: "a Pintada". */
const bornOn = (records: AnimalRecords, day: LocalDate): string[] =>
  birthsOf(records)
    .filter(({ date }) => date === day)
    .flatMap(({ calves }) => calves.map((calf) => animalMention(calf, records.animal)));

interface SameDayQuestionProps {
  readonly calves: readonly string[];
  readonly value: 'twin' | 'same' | null;
  readonly onChange: (value: 'twin' | 'same') => void;
}

/** Two people may copy the same notebook, and a calf cannot be removed yet. */
function SameDayQuestion({ calves, value, onChange }: SameDayQuestionProps) {
  if (calves.length === 0) return null;
  const born = `${calves.length === 1 ? 'nasceu' : 'nasceram'} ${calves.join(' e ')}`;
  return (
    <ChoiceGroup
      legend={`Nesse dia já ${born}. É outro bezerro?`}
      choices={SAME_DAY}
      value={value}
      onChange={onChange}
      columns={2}
    />
  );
}
