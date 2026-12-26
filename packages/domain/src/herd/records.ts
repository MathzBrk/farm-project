import type { LocalDate } from '../local-date';

/** Who recorded something, and when by the phone's clock (ISO 8601, UTC, with milliseconds). */
export type Registration = {
  readonly registeredBy: string;
  readonly registeredAt: string;
};

export type Sex = 'F' | 'M';

/** The type keeps a price off a dead animal and a cause of death off a sold one. */
export type ExitDetails =
  | {
      readonly reason: 'sold';
      readonly salePriceInCents: number | null;
      readonly buyer: string | null;
    }
  | { readonly reason: 'died'; readonly deathCause: string | null };

/** The animal was sold or died. It stays in the records and never comes back. */
export type Exit = Registration & { readonly leftOn: LocalDate } & ExitDetails;

export type Animal = Registration & {
  readonly id: string;
  readonly name: string | null;
  readonly earTag: string | null;
  readonly sex: Sex;
  readonly breed: string | null;
  readonly bornOn: LocalDate | null;
  readonly motherId: string | null;
  /** The calving it was born in; null when the birth was not recorded. */
  readonly calvingId: string | null;
  /** Used only when no insemination tells the father. */
  readonly fatherName: string | null;
  /** The chosen cover; null means the latest photo. */
  readonly coverPhotoId: string | null;
  readonly exit: Exit | null;
};

export type AnimalPhoto = Registration & {
  readonly id: string;
  readonly animalId: string;
  readonly takenOn: LocalDate;
  /** Null while the file is only on the phone that took it. */
  readonly uploadedAt: string | null;
};

export type Insemination = Registration & {
  readonly id: string;
  readonly cowId: string;
  /** The semen's sire, as the family calls it; null when it was not written down. */
  readonly fatherName: string | null;
  readonly occurredOn: LocalDate;
};

export type Pregnancy = Registration & {
  readonly id: string;
  readonly cowId: string;
  readonly inseminationId: string;
  readonly confirmedOn: LocalDate;
};

export type PregnancyLoss = Registration & {
  readonly id: string;
  readonly cowId: string;
  readonly pregnancyId: string;
  readonly occurredOn: LocalDate;
};

/** Live calves are animals that point here. A stillborn calf is only counted. */
export type Calving = Registration & {
  readonly id: string;
  readonly cowId: string;
  readonly inseminationId: string | null;
  readonly occurredOn: LocalDate;
  readonly stillbornCount: number;
};

export type Weaning = Registration & {
  readonly id: string;
  readonly calfId: string;
  readonly occurredOn: LocalDate;
};

export type Note = Registration & {
  readonly id: string;
  /** Null for a note about the farm. */
  readonly animalId: string | null;
  readonly body: string;
  readonly notedOn: LocalDate;
};

/** What a mother's profile needs to know about each of her calves. */
export type Offspring = {
  readonly animal: Animal;
  readonly weaning: Weaning | null;
  /** A female that was inseminated, got pregnant or calved is no longer a nursing calf. */
  readonly hasBreedingEvents: boolean;
};

/** One animal with every record about it. The caller leaves voided records out. */
export type AnimalRecords = {
  readonly animal: Animal;
  readonly inseminations: readonly Insemination[];
  readonly pregnancies: readonly Pregnancy[];
  readonly pregnancyLosses: readonly PregnancyLoss[];
  readonly calvings: readonly Calving[];
  readonly weaning: Weaning | null;
  readonly offspring: readonly Offspring[];
  readonly photos: readonly AnimalPhoto[];
  readonly notes: readonly Note[];
};

/** Who is recording, when, and the current date, which the domain never reads by itself. */
export type Recording = Registration & { readonly today: LocalDate };
