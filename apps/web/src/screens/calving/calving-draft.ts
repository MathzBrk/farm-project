import type { Insemination, LocalDate, Sex } from '@family-herd/domain/herd';

import type { ChosenPhoto } from '@/components/PhotoField';
import type { AnimalView } from '@/herd/animal-view';
import { calvingOn } from '@/herd/birth-operation';
import type { HerdOperation } from '@/herd/operations';
import { newId } from '@/lib/new-id';

/** What the person has told about one calf so far. */
export interface CalfDraft {
  readonly id: string;
  /** Null until the person chooses. */
  readonly kind: Sex | 'stillborn' | null;
  readonly name: string;
  readonly photo: ChosenPhoto | null;
}

export const newCalfDraft = (): CalfDraft => ({ id: newId(), kind: null, name: '', photo: null });

interface CalvingDraft {
  /** The step on the screen: a question that was not asked yet is not missing. */
  readonly step: number;
  readonly calvingId: string;
  readonly cow: AnimalView;
  readonly day: LocalDate | null;
  readonly insemination: Insemination | null;
  readonly calves: readonly CalfDraft[];
  /** Asked only when the insemination does not tell it. */
  readonly semen: string | null | undefined;
}

/** The semen has a place only in an insemination or in a live calf. */
export const mustAskSemen = (
  insemination: Insemination | null,
  calves: readonly CalfDraft[],
): boolean =>
  insemination ? insemination.fatherName === null : calves.some(({ kind }) => kind !== 'stillborn');

/** Everything to record about the calving, or a sentence about the answer that is missing. */
export function calvingAnswers(draft: CalvingDraft): HerdOperation[] | string {
  const { step, cow, day, calves, semen } = draft;
  if (day === null) return 'Escolha o dia';
  if (calvingOn(cow.records, day)) return 'Esse parto já foi anotado';
  if (step > 1 && calves.some(({ kind }) => kind === null)) return 'Escolha como é o bezerro';
  if (step > 2 && semen === undefined) return 'Escolha o sêmen';
  return calvingOperations(draft, day, semen ?? null);
}

function calvingOperations(
  { calvingId, cow, insemination, calves }: CalvingDraft,
  day: LocalDate,
  fatherName: string | null,
): HerdOperation[] {
  const { breed } = cow.records.animal;
  const tellsSemen = insemination?.fatherName === null && fatherName !== null;
  return [
    ...(tellsSemen
      ? [
          {
            type: 'correctInseminationFather' as const,
            data: { inseminationId: insemination.id, fatherName },
          },
        ]
      : []),
    {
      type: 'registerCalving',
      data: {
        calvingId,
        cowId: cow.id,
        inseminationId: insemination?.id ?? null,
        occurredOn: day,
        stillbornCount: calves.filter(({ kind }) => kind === 'stillborn').length,
        fatherName: insemination ? null : fatherName,
        calves: calves.flatMap(({ id, kind, name }) =>
          kind === 'F' || kind === 'M'
            ? [
                {
                  animalId: id,
                  name: name.trim() || null,
                  earTag: null,
                  sex: kind,
                  breed,
                },
              ]
            : [],
        ),
      },
    },
  ];
}

/** The photos of the live calves. One from the gallery counts as taken on the day of the calving. */
export const calfPhotos = (calves: readonly CalfDraft[], day: LocalDate, today: LocalDate) =>
  calves.flatMap(({ id, kind, photo }) =>
    photo && (kind === 'F' || kind === 'M')
      ? [{ photo, animalId: id, takenOn: photo.isFromCamera ? today : day }]
      : [],
  );
