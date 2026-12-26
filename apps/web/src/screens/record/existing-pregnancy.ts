import type { LocalDate } from '@family-herd/domain/herd';

import type { HerdOperation } from '@/herd/operations';

interface ExistingPregnancy {
  readonly cowId: string;
  readonly inseminationId: string;
  readonly pregnancyId: string;
  readonly inseminatedOn: LocalDate | null;
  readonly semen: string | null | undefined;
  readonly confirmedOn: LocalDate | null;
}

/** An insemination nobody had written down and its pregnancy, or what is missing to record them. */
export function existingPregnancy(answers: ExistingPregnancy): readonly HerdOperation[] | string {
  const { inseminatedOn, semen, confirmedOn, pregnancyId, ...cow } = answers;
  if (inseminatedOn === null) return 'Escolha o dia da inseminação';
  if (semen === undefined) return 'Escolha o sêmen';
  if (confirmedOn === null) return 'Escolha o dia em que viu';
  return [
    {
      type: 'registerInsemination',
      data: { ...cow, fatherName: semen, occurredOn: inseminatedOn },
    },
    { type: 'registerPregnancy', data: { ...cow, pregnancyId, confirmedOn } },
  ];
}
