import type { Animal } from '@family-herd/domain/herd';

/** A cow with nothing known but its sex: each test adds what it is about. */
export const anAnimal = (overrides: Partial<Animal> = {}): Animal => ({
  id: 'animal',
  name: null,
  earTag: null,
  sex: 'F',
  breed: null,
  bornOn: null,
  motherId: null,
  calvingId: null,
  fatherName: null,
  coverPhotoId: null,
  exit: null,
  registeredBy: 'rosana',
  registeredAt: '2026-01-01T12:00:00.000Z',
  ...overrides,
});
