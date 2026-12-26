import type { Sex } from '@family-herd/domain/herd';
import { useState } from 'react';

import { type Choice, ChoiceGroup } from '@/components/ChoiceGroup';
import { Input } from '@/components/ui/input';

import type { NewAnimalAnswers } from './new-animal';

const SEXES: readonly Choice<Sex>[] = [
  { value: 'F', label: 'Fêmea' },
  { value: 'M', label: 'Macho' },
];

const BREEDS = ['Girolando', 'Gir', 'Holandesa'];
const OTHER = 'Outra';

interface SexAndBreedStepProps {
  readonly answers: NewAnimalAnswers;
  readonly onChange: (answers: Partial<NewAnimalAnswers>) => void;
}

export function SexAndBreedStep({ answers: { sex, breed }, onChange }: SexAndBreedStepProps) {
  const [choice, setChoice] = useState(() => {
    if (breed === '') return null;
    return BREEDS.includes(breed) ? breed : OTHER;
  });
  return (
    <>
      <ChoiceGroup
        large
        legend="Fêmea ou macho?"
        choices={SEXES}
        value={sex}
        onChange={(picked) => {
          onChange({ sex: picked });
        }}
        columns={2}
      />
      <ChoiceGroup
        legend="Raça"
        hint="se souber"
        choices={[...BREEDS, OTHER].map((label) => ({ value: label, label }))}
        value={choice}
        onChange={(picked) => {
          setChoice(picked);
          onChange({ breed: picked === OTHER ? '' : picked });
        }}
        columns={2}
      />
      {choice === OTHER && (
        <Input
          aria-label="Qual raça?"
          placeholder="Qual raça?"
          value={breed}
          onChange={(event) => {
            onChange({ breed: event.target.value });
          }}
        />
      )}
    </>
  );
}
