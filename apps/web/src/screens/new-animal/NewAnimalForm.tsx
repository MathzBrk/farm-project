import { useState } from 'react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';

import { FormScreen } from '@/components/FormScreen';
import { PhotoField } from '@/components/PhotoField';
import { Button } from '@/components/ui/button';
import { ownerOfTag } from '@/herd/ear-tag';
import { useHerd } from '@/herd/herd-context';
import { newId } from '@/lib/new-id';
import { useGoBack } from '@/lib/use-go-back';
import { useSaving } from '@/screens/record/use-recording';

import { NameStep } from './NameStep';
import { LAST_STEP, type NewAnimalAnswers, newAnimalOperations, NO_ANSWERS } from './new-animal';
import { OriginStep } from './OriginStep';
import { SexAndBreedStep } from './SexAndBreedStep';

/** "Novo animal", in four steps. Only the sex and how it came to be here are required. */
export function NewAnimalForm() {
  const [step, setStep] = useState(1);
  const { answers, change, tagOwner, saving } = useNewAnimal(step);
  const isLast = step === LAST_STEP;
  const goOn = () => {
    setStep(step + 1);
  };
  const goBack = () => {
    setStep(step - 1);
  };

  return (
    <FormScreen
      title="Animal novo"
      step={{ current: step, count: LAST_STEP }}
      problem={saving.problem}
      submitLabel={isLast ? 'Salvar' : 'Continuar'}
      onSave={isLast ? saving.onSave : goOn}
      onBack={step > 1 ? goBack : null}
      onClose={useGoBack('/animals')}
    >
      {step === 1 && (
        <PhotoField
          large
          legend="Tire uma foto"
          value={answers.photo}
          onChange={(photo) => {
            change({ photo });
          }}
        />
      )}
      {step === 1 && !answers.photo && (
        <Button
          variant="ghost"
          onClick={goOn}
          className="underline decoration-1 underline-offset-2"
        >
          Pular, tiro depois
        </Button>
      )}
      {step === 2 && <NameStep answers={answers} onChange={change} tagOwner={tagOwner} />}
      {step === 3 && <SexAndBreedStep answers={answers} onChange={change} />}
      {step === LAST_STEP && <OriginStep answers={answers} onChange={change} />}
    </FormScreen>
  );
}

/** The answers, kept while the person goes back and forth between the steps. */
function useNewAnimal(step: number) {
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
    photos: photo && step === LAST_STEP ? [{ photo, animalId: ids.animalId, takenOn: today }] : [],
    onSaved: () => {
      toast.success(
        `Cadastrado: ${name.trim() || (earTag.trim() && `nº ${earTag.trim()}`) || 'animal sem nome'}`,
      );
      void navigate(`/animals/${ids.animalId}`, { replace: true });
    },
  });
  const change = (changed: Partial<NewAnimalAnswers>) => {
    setAnswers((before) => ({ ...before, ...changed }));
  };
  return { answers, change, tagOwner, saving };
}
