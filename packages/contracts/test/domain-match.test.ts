import {
  type Animal,
  type AnimalChanges,
  type AnimalPhoto,
  type AnimalRecords,
  availableActions,
  breedingState,
  type Calving,
  type HerdErrorCode,
  type Insemination,
  type NewAnimal,
  type NewCalving,
  type NewExit,
  type NewInsemination,
  type NewNote,
  type NewPhoto,
  type NewPregnancy,
  type NewPregnancyLoss,
  type NewWeaning,
  type Note,
  type NoteChanges,
  type Pregnancy,
  type PregnancyLoss,
  type Weaning,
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

it("works out a cow's state and actions from a pulled farm", () => {
  const [cow, calf] = farm.animals;
  if (!cow || !calf) throw new Error('The farm fixture has a cow and her calf');
  const { photos, inseminations, pregnancies, pregnancyLosses, calvings, weanings, notes } =
    pullResponseSchema.parse(farm);
  const records: AnimalRecords = {
    animal: cow,
    inseminations,
    pregnancies,
    pregnancyLosses,
    calvings,
    weaning: null,
    offspring: [{ animal: calf, weaning: weanings[0] ?? null, hasBreedingEvents: false }],
    photos,
    notes,
  };

  expect(breedingState(records, '2026-12-26')).toMatchObject({
    type: 'pregnant',
    expectedCalving: { around: '2026-12-30', group: 'nextDays' },
  });
  expect(availableActions(records, '2026-12-26')).toEqual([
    'registerCalving',
    'registerPregnancyLoss',
    'registerExit',
  ]);
});
