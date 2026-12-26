import type { LocalDate } from '../local-date';
import type { Animal, ExitDetails } from './records';

// What the family fills in, with the same fields as each sync operation. The caller creates
// the ids. Null means "not known".

export type NewAnimal = { readonly animalId: string } & Pick<
  Animal,
  'name' | 'earTag' | 'sex' | 'breed' | 'bornOn' | 'motherId' | 'calvingId' | 'fatherName'
>;

/** A missing field stays as it is; null clears it. */
export type AnimalChanges = Partial<Omit<NewAnimal, 'animalId' | 'calvingId'>>;

export type NewExit = { readonly animalId: string; readonly leftOn: LocalDate } & ExitDetails;

export type NewInsemination = {
  readonly inseminationId: string;
  readonly cowId: string;
  readonly fatherName: string | null;
  readonly occurredOn: LocalDate;
};

export type NewPregnancy = {
  readonly pregnancyId: string;
  readonly cowId: string;
  readonly inseminationId: string;
  readonly confirmedOn: LocalDate;
};

export type NewPregnancyLoss = {
  readonly pregnancyLossId: string;
  readonly cowId: string;
  readonly pregnancyId: string;
  readonly occurredOn: LocalDate;
};

export type NewCalf = Pick<NewAnimal, 'animalId' | 'name' | 'earTag' | 'sex' | 'breed'>;

export type NewCalving = {
  readonly calvingId: string;
  readonly cowId: string;
  readonly inseminationId: string | null;
  readonly occurredOn: LocalDate;
  readonly stillbornCount: number;
  /** Goes to the calves, and only when there is no insemination to tell the father. */
  readonly fatherName: string | null;
  /** The live calves; empty when an old calving has no known calf. */
  readonly calves: readonly NewCalf[];
};

export type NewWeaning = {
  readonly weaningId: string;
  readonly calfId: string;
  readonly occurredOn: LocalDate;
};

export type NewPhoto = {
  readonly photoId: string;
  readonly animalId: string;
  readonly takenOn: LocalDate;
};

export type NewNote = {
  readonly noteId: string;
  readonly animalId: string;
  readonly body: string;
  readonly notedOn: LocalDate;
};

export type NoteChanges = Pick<NewNote, 'body' | 'notedOn'>;
