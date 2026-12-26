import type { LocalDate } from '@family-herd/domain/herd';
import { useState } from 'react';

import { DateField } from '@/components/DateField';
import { SemenField } from '@/components/SemenField';
import { inseminationOfPregnancy } from '@/herd/calving-insemination';
import { newId } from '@/lib/new-id';
import { existingPregnancy } from '@/screens/record/existing-pregnancy';
import { useFormAnimal } from '@/screens/record/use-recording';

import { NotebookForm } from './NotebookForm';

export function NotebookInsemination() {
  const { id: cowId } = useFormAnimal();
  const [inseminationId] = useState(newId);
  const [semen, setSemen] = useState<string | null | undefined>();
  return (
    <NotebookForm
      title="Inseminação"
      answersOn={(occurredOn) => {
        if (semen === undefined) return 'Escolha o sêmen';
        const data = { inseminationId, cowId, fatherName: semen, occurredOn };
        return [{ type: 'registerInsemination', data }];
      }}
    >
      {() => <SemenField legend="Qual sêmen?" value={semen} onChange={setSemen} />}
    </NotebookForm>
  );
}

/** A pregnancy comes from an insemination. When none was written down before it, it asks for one. */
export function NotebookPregnancy() {
  const { id: cowId, records } = useFormAnimal();
  const [ids] = useState(() => ({ inseminationId: newId(), pregnancyId: newId() }));
  const [inseminatedOn, setInseminatedOn] = useState<LocalDate | null>(null);
  const [semen, setSemen] = useState<string | null | undefined>();
  return (
    <NotebookForm
      title="Ficou prenhe"
      answersOn={(confirmedOn) => {
        const known = inseminationOfPregnancy(records, confirmedOn);
        if (!known) {
          return existingPregnancy({ ...ids, cowId, inseminatedOn, semen, confirmedOn });
        }
        const isRecorded = records.pregnancies.some(
          ({ inseminationId }) => inseminationId === known.id,
        );
        if (isRecorded) return 'Essa prenhez já foi anotada';
        const data = { pregnancyId: ids.pregnancyId, cowId, inseminationId: known.id, confirmedOn };
        return [{ type: 'registerPregnancy', data }];
      }}
    >
      {(day) =>
        day !== null &&
        !inseminationOfPregnancy(records, day) && (
          <>
            <p className="rounded-lg bg-muted px-3.5 py-3 text-lg text-[#3f3f46]">
              Não tem inseminação anotada antes desse dia. Anote junto:
            </p>
            <DateField
              label="Quando foi inseminada?"
              value={inseminatedOn}
              onChange={setInseminatedOn}
            />
            <SemenField legend="Qual sêmen?" value={semen} onChange={setSemen} />
          </>
        )
      }
    </NotebookForm>
  );
}

export function NotebookWeaning() {
  const { id: calfId } = useFormAnimal();
  const [weaningId] = useState(newId);
  return (
    <NotebookForm
      title="Desmamou"
      answersOn={(occurredOn) => [
        { type: 'registerWeaning', data: { weaningId, calfId, occurredOn } },
      ]}
    />
  );
}
