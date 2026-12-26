import type {
  Animal,
  AnimalPhoto,
  AnimalRecords,
  Calving,
  Exit,
  Insemination,
  Note,
  Offspring,
  Pregnancy,
  PregnancyLoss,
  Recording,
  Weaning,
} from './records';

// Valid records for tests: each test overrides only what it is about. The default cow is
// "mimosa", inseminated on 2026-01-10 and confirmed pregnant on 2026-03-10.

export const TODAY = '2026-12-26';

const registration = { registeredBy: 'maria', registeredAt: '2026-01-01T12:00:00.000Z' };

export const aRecording: Recording = {
  registeredBy: 'joao',
  registeredAt: '2026-12-26T09:00:00.000Z',
  today: TODAY,
};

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
    ...registration,
    ...overrides,
  };
}

export const soldOn = (leftOn: string): Exit => ({
  reason: 'sold',
  leftOn,
  salePriceInCents: null,
  buyer: null,
  ...registration,
});

export const anInsemination = (overrides: Partial<Insemination> = {}): Insemination => ({
  id: 'insemination',
  cowId: 'mimosa',
  fatherName: null,
  occurredOn: '2026-01-10',
  ...registration,
  ...overrides,
});

export const aPregnancy = (overrides: Partial<Pregnancy> = {}): Pregnancy => ({
  id: 'pregnancy',
  cowId: 'mimosa',
  inseminationId: 'insemination',
  confirmedOn: '2026-03-10',
  ...registration,
  ...overrides,
});

export const aLoss = (overrides: Partial<PregnancyLoss> = {}): PregnancyLoss => ({
  id: 'loss',
  cowId: 'mimosa',
  pregnancyId: 'pregnancy',
  occurredOn: '2026-05-10',
  ...registration,
  ...overrides,
});

export const aCalving = (overrides: Partial<Calving> = {}): Calving => ({
  id: 'calving',
  cowId: 'mimosa',
  inseminationId: 'insemination',
  occurredOn: '2026-10-20',
  stillbornCount: 0,
  ...registration,
  ...overrides,
});

export const aWeaning = (overrides: Partial<Weaning> = {}): Weaning => ({
  id: 'weaning',
  calfId: 'mimosa',
  occurredOn: '2026-06-01',
  ...registration,
  ...overrides,
});

export const aPhoto = (overrides: Partial<AnimalPhoto> = {}): AnimalPhoto => ({
  id: 'photo',
  animalId: 'mimosa',
  takenOn: '2026-01-01',
  uploadedAt: null,
  ...registration,
  ...overrides,
});

export const aNote = (overrides: Partial<Note> = {}): Note => ({
  id: 'note',
  animalId: 'mimosa',
  body: 'Vacinada',
  notedOn: '2026-01-01',
  ...registration,
  ...overrides,
});

/** A calf born in the default calving. */
export const aCalf = (overrides: Partial<Animal> = {}): Animal =>
  anAnimal({
    id: 'calf',
    name: null,
    motherId: 'mimosa',
    calvingId: 'calving',
    bornOn: '2026-10-20',
    ...overrides,
  });

export const anOffspring = (overrides: Partial<Offspring> = {}): Offspring => ({
  animal: aCalf(),
  weaning: null,
  hasBreedingEvents: false,
  ...overrides,
});

/** An animal without any record, unless given. */
export function recordsOf(overrides: Partial<AnimalRecords> = {}): AnimalRecords {
  return {
    animal: anAnimal(),
    inseminations: [],
    pregnancies: [],
    pregnancyLosses: [],
    calvings: [],
    weaning: null,
    offspring: [],
    photos: [],
    notes: [],
    ...overrides,
  };
}
