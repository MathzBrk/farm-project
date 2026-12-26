import type {
  Animal,
  AnimalPhoto,
  Calving,
  Insemination,
  Note,
  Pregnancy,
  PregnancyLoss,
  Weaning,
} from '@family-herd/domain/herd';
import { expect, it } from 'vitest';

import { pullResponseSchema } from '../src/sync/index';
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
