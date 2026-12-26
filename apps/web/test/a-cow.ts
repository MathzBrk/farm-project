import type { AnimalRecords } from '@family-herd/domain/herd';

import { anAnimal } from './an-animal';

/** The records of a cow with nothing recorded: each test adds what it is about. */
export const aCow = (records: Partial<AnimalRecords> = {}): AnimalRecords => ({
  animal: anAnimal(),
  inseminations: [],
  pregnancies: [],
  pregnancyLosses: [],
  calvings: [],
  weaning: null,
  offspring: [],
  photos: [],
  notes: [],
  ...records,
});
