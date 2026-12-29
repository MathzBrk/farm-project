import type { Insemination, LocalDate } from '@family-herd/domain/herd';
import { useState } from 'react';
import { useNavigate } from 'react-router';

import { DayField } from '@/components/DayField';
import { FormScreen } from '@/components/FormScreen';
import { SemenField } from '@/components/SemenField';
import { animalMention, semenLabel } from '@/herd/animal-labels';
import type { AnimalView } from '@/herd/animal-view';
import { inseminationOfCalving } from '@/herd/calving-insemination';
import { shortDate } from '@/herd/dates';
import { useHerd } from '@/herd/herd-context';
import { newId } from '@/lib/new-id';
import { useGoBack } from '@/lib/use-go-back';
import { useFormAnimal, useSaving } from '@/screens/record/use-recording';

import { CalvesStep } from './CalvesStep';
import {
  type CalfDraft,
  calfPhotos,
  calvingAnswers,
  mustAskSemen,
  newCalfDraft,
} from './calving-draft';

/** "Parto": the day, the calves and, only when no insemination tells it, the semen. */
export function CalvingForm() {
  const cow = useFormAnimal();
  const close = useGoBack(`/animals/${cow.id}`);
  const [step, setStep] = useState(1);
  const { day, setDay, calves, setCalves, semen, setSemen, insemination, saving } = useCalving(
    cow,
    step,
  );
  const stepCount = mustAskSemen(insemination, calves) ? 3 : 2;
  const isLast = step === stepCount;
  const goOn = () => {
    setStep(step + 1);
  };
  const goBack = () => {
    setStep(step - 1);
  };

  return (
    <FormScreen
      animal={cow}
      title={`Parto d${animalMention(cow.records.animal, cow.mother)}`}
      step={{ current: step, count: stepCount }}
      isBusy={saving.isBusy}
      problem={saving.problem}
      noSpace={isLast ? saving.noSpace : null}
      submitLabel={isLast ? 'Salvar parto' : 'Continuar'}
      onSave={isLast ? saving.onSave : goOn}
      onBack={step > 1 ? goBack : null}
      onClose={close}
    >
      {step === 1 && <DayField large legend="Quando nasceu?" value={day} onChange={setDay} />}
      {step === 2 && (
        <>
          <CalvesStep calves={calves} onChange={setCalves} />
          <KnownFather insemination={insemination} />
        </>
      )}
      {step === 3 && (
        <SemenField large legend="Qual foi o sêmen?" value={semen} onChange={setSemen} />
      )}
    </FormScreen>
  );
}

/** The answers, kept while the person goes back and forth between the steps. */
function useCalving(cow: AnimalView, step: number) {
  const { today } = useHerd();
  const navigate = useNavigate();
  const [calvingId] = useState(newId);
  const [day, setDay] = useState<LocalDate | null>(today);
  const [calves, setCalves] = useState<readonly CalfDraft[]>(() => [newCalfDraft()]);
  const [semen, setSemen] = useState<string | null>();
  const insemination = day === null ? null : inseminationOfCalving(cow.records, day);
  const saving = useSaving({
    operations: calvingAnswers({ step, calvingId, cow, day, insemination, calves, semen }),
    photos: day === null ? [] : calfPhotos(calves, day, today),
    message: 'Parto anotado',
    nextScreenSaysIt: true,
    // In the place of the form, so going back does not open it again.
    leave: () => void navigate(`/animals/${cow.id}/calving/${calvingId}`, { replace: true }),
  });
  return { day, setDay, calves, setCalves, semen, setSemen, insemination, saving };
}

function KnownFather({ insemination }: { readonly insemination: Insemination | null }) {
  const { today } = useHerd();
  if (!insemination?.fatherName) return null;
  return (
    <p className="rounded-lg bg-muted px-3.5 py-3 text-lg text-[#3f3f46]">
      Pai: <b>{semenLabel(insemination.fatherName)}</b>, da inseminação de{' '}
      {shortDate(insemination.occurredOn, today)}.
    </p>
  );
}
