import type {
  Animal,
  AnimalChanges,
  AnimalPhoto,
  Calving,
  HerdErrorCode,
  Insemination,
  NewAnimal,
  NewCalving,
  NewExit,
  NewInsemination,
  NewNote,
  NewPhoto,
  NewPregnancy,
  NewPregnancyLoss,
  NewWeaning,
  Note,
  NoteChanges,
  Pregnancy,
  PregnancyLoss,
  Weaning,
} from '@family-herd/domain/herd';
import { expect, it } from 'vitest';

import { pullResponseSchema, RejectionCode, type SyncOperation } from '../src/sync/index';
import { farm } from './farm.fixture';

// The contracts and the domain do not import each other. These assignments fail typecheck
// when the two drift apart, so wire data can go into a domain function without mapping.

interface DomainRecords {
  readonly animals: readonly Animal[];
  readonly photos: readonly AnimalPhoto[];
  readonly inseminations: readonly Insemination[];
  readonly pregnancies: readonly Pregnancy[];
  readonly pregnancyLosses: readonly PregnancyLoss[];
  readonly calvings: readonly Calving[];
  readonly weanings: readonly Weaning[];
  readonly notes: readonly Note[];
}

it('pulls records the domain takes as they are', () => {
  const records: DomainRecords = pullResponseSchema.parse(farm);

  expect(records.animals).toHaveLength(farm.animals.length);
});

interface DomainInputs {
  registerAnimal: NewAnimal;
  updateAnimal: { changes: AnimalChanges };
  registerExit: NewExit;
  registerInsemination: NewInsemination;
  registerPregnancy: NewPregnancy;
  registerPregnancyLoss: NewPregnancyLoss;
  registerCalving: NewCalving;
  registerWeaning: NewWeaning;
  registerPhoto: NewPhoto;
  registerNote: NewNote;
  updateNote: NoteChanges;
}

type DataOf<T extends SyncOperation['type']> = Extract<SyncOperation, { type: T }>['data'];

/** `true` for each operation whose data fits its domain input, otherwise `false`. */
type Fits = { [T in keyof DomainInputs]: DataOf<T> extends DomainInputs[T] ? true : false };

it('sends operation data the domain takes as it is', () => {
  const fits: Fits = {
    registerAnimal: true,
    updateAnimal: true,
    registerExit: true,
    registerInsemination: true,
    registerPregnancy: true,
    registerPregnancyLoss: true,
    registerCalving: true,
    registerWeaning: true,
    registerPhoto: true,
    registerNote: true,
    updateNote: true,
  };

  expect(Object.values(fits)).not.toContain(false);
});

it('can send every change to an animal', () => {
  // Every change is optional, so `Fits` does not notice when the contract lacks one.
  type Sent = keyof DataOf<'updateAnimal'>['changes'];
  const missing: Exclude<keyof AnimalChanges, Sent>[] = [];
  const none: never[] = missing;

  expect(none).toEqual([]);
});

it('can send every domain error as a rejection', () => {
  const missing: Exclude<HerdErrorCode, RejectionCode>[] = [];
  const none: never[] = missing;

  expect(none).toEqual([]);
  expect(RejectionCode).toHaveProperty('INVALID_OPERATION');
});
