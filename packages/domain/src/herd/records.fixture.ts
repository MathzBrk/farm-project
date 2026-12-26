import type { Animal } from './records';

// Valid records for tests: each test overrides only what it is about.

export function anAnimal(overrides: Partial<Animal> = {}): Animal {
  return {
    id: 'mimosa',
    name: 'Mimosa',
    earTag: null,
    sex: 'F',
    breed: null,
    bornOn: null,
    motherId: null,
    calvingId: null,
    fatherName: null,
    coverPhotoId: null,
    exit: null,
    registeredBy: 'maria',
    registeredAt: '2026-01-01T12:00:00.000Z',
    ...overrides,
  };
}
