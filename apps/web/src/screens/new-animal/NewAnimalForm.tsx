import { useState } from 'react';
import { useNavigate } from 'react-router';

import { FormScreen } from '@/components/FormScreen';
import { PhotoField } from '@/components/PhotoField';
import { Button } from '@/components/ui/button';
import { ownerOfTag } from '@/herd/ear-tag';
import { useHerd } from '@/herd/herd-context';
import { newId } from '@/lib/new-id';
import { useGoBack } from '@/lib/use-go-back';
import { useSaving } from '@/screens/record/use-recording';

import { NameStep } from './NameStep';
import {
  type NewAnimalAnswers,
  newAnimalOperations,
  type NewAnimalStep,
  NO_ANSWERS,
  stepsOf,
} from './new-animal';
import { OriginStep } from './OriginStep';
import { SexAndBreedStep } from './SexAndBreedStep';

/** "Novo animal", one question at a time. Only the sex and how it came to be here are required. */
export function NewAnimalForm() {
  const steps = stepsOf(useHerd().takesPhotos);
  const [index, setIndex] = useState(0);
  const step = steps[index] ?? 'origin';
  const { answers, change, tagOwner, saving } = useNewAnimal(step);
  const isLast = step === 'origin';
  const goOn = () => {
    setIndex(index + 1);
  };
  const goBack = () => {
    setIndex(index - 1);
  };

  return (
    <FormScreen
      title="Animal novo"
      step={{ current: index + 1, count: steps.length }}
      isBusy={saving.isBusy}
      problem={saving.problem}
      noSpace={isLast ? saving.noSpace : null}
      submitLabel={isLast ? 'Salvar' : 'Continuar'}
      onSave={isLast ? saving.onSave : goOn}
      onBack={index > 0 ? goBack : null}
      onClose={useGoBack('/animals')}
    >
      {step === 'photo' && <PhotoStep answers={answers} onChange={change} onSkip={goOn} />}
      {step === 'name' && <NameStep answers={answers} onChange={change} tagOwner={tagOwner} />}
      {step === 'sexAndBreed' && <SexAndBreedStep answers={answers} onChange={change} />}
      {step === 'origin' && <OriginStep answers={answers} onChange={change} />}
    </FormScreen>
  );
}

interface PhotoStepProps {
  readonly answers: NewAnimalAnswers;
  readonly onChange: (changed: Partial<NewAnimalAnswers>) => void;
  readonly onSkip: () => void;
}

function PhotoStep({ answers: { photo }, onChange, onSkip }: PhotoStepProps) {
  return (
    <>
      <PhotoField
        large
        legend="Tire uma foto"
        value={photo}
        onChange={(chosen) => {
          onChange({ photo: chosen });
        }}
      />
      {!photo && (
        <Button
          variant="ghost"
          onClick={onSkip}
          className="underline decoration-1 underline-offset-2"
        >
          Pular, tiro depois
        </Button>
      )}
    </>
  );
}

/** The answers, kept while the person goes back and forth between the steps. */
function useNewAnimal(step: NewAnimalStep) {
  const { animals, today } = useHerd();
  const navigate = useNavigate();
  const [ids] = useState(() => ({ animalId: newId(), calvingId: newId() }));
  const [answers, setAnswers] = useState(NO_ANSWERS);
  const { photo, name, earTag } = answers;
  const known = animals.map(({ records }) => records.animal);
  const ownerId = ownerOfTag(known, earTag)?.id;
  const tagOwner = animals.find(({ id }) => id === ownerId) ?? null;
  const saving = useSaving({
    operations: newAnimalOperations(answers, { step, tagOwner, animals, ...ids }),
    photos: photo && step === 'origin' ? [{ photo, animalId: ids.animalId, takenOn: today }] : [],
    message: `Cadastrado: ${name.trim() || (earTag.trim() && `nº ${earTag.trim()}`) || 'animal sem nome'}`,
    leave: () => void navigate(`/animals/${ids.animalId}`, { replace: true }),
  });
  const change = (changed: Partial<NewAnimalAnswers>) => {
    setAnswers((before) => ({ ...before, ...changed }));
  };
  return { answers, change, tagOwner, saving };
}
