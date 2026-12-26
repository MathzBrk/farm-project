import { type Choice, ChoiceGroup } from '@/components/ChoiceGroup';
import { DayField } from '@/components/DayField';

import { MotherField } from './MotherField';
import type { NewAnimalAnswers } from './new-animal';

const ORIGINS: readonly Choice<NonNullable<NewAnimalAnswers['origin']>>[] = [
  { value: 'bornHere', label: 'Nasceu aqui', details: 'filho de uma vaca da fazenda' },
  { value: 'alreadyHere', label: 'Já estava aqui', details: 'antes de usar o aplicativo' },
];

interface OriginStepProps {
  readonly answers: NewAnimalAnswers;
  readonly onChange: (answers: Partial<NewAnimalAnswers>) => void;
}

export function OriginStep({ answers, onChange }: OriginStepProps) {
  const { origin, mother, bornOn } = answers;
  return (
    <>
      <ChoiceGroup
        large
        legend="Como chegou?"
        choices={ORIGINS}
        value={origin}
        onChange={(picked) => {
          onChange({ origin: picked });
        }}
        columns={1}
      />
      {origin === 'bornHere' && (
        <>
          <MotherField
            value={mother}
            onChange={(picked) => {
              onChange({ mother: picked });
            }}
          />
          <DayField
            legend="Quando nasceu?"
            value={bornOn}
            onChange={(picked) => {
              onChange({ bornOn: picked });
            }}
          />
        </>
      )}
    </>
  );
}
