import { z } from 'zod';

import { date, id, instant, sex } from './fields';

// What the server has already accepted, so there are no size limits here: one odd record must
// not stop the phone from reading the whole farm.

const registration = { registeredBy: id, registeredAt: instant };
const text = z.string().nullable();

const exit = z.discriminatedUnion('reason', [
  z.object({
    ...registration,
    leftOn: date,
    reason: z.literal('sold'),
    salePriceInCents: z.int().nullable(),
    buyer: text,
  }),
  z.object({ ...registration, leftOn: date, reason: z.literal('died'), deathCause: text }),
]);

export const animal = z.object({
  id,
  name: text,
  earTag: text,
  sex,
  breed: text,
  bornOn: date.nullable(),
  motherId: id.nullable(),
  calvingId: id.nullable(),
  fatherName: text,
  coverPhotoId: id.nullable(),
  exit: exit.nullable(),
  ...registration,
});

export const animalPhoto = z.object({
  id,
  animalId: id,
  takenOn: date,
  uploadedAt: instant.nullable(),
  ...registration,
});

export const insemination = z.object({
  id,
  cowId: id,
  fatherName: text,
  occurredOn: date,
  ...registration,
});

export const pregnancy = z.object({
  id,
  cowId: id,
  inseminationId: id,
  confirmedOn: date,
  ...registration,
});

export const pregnancyLoss = z.object({
  id,
  cowId: id,
  pregnancyId: id,
  occurredOn: date,
  ...registration,
});

export const calving = z.object({
  id,
  cowId: id,
  inseminationId: id.nullable(),
  occurredOn: date,
  stillbornCount: z.int(),
  ...registration,
});

export const weaning = z.object({ id, calfId: id, occurredOn: date, ...registration });

export const note = z.object({
  id,
  animalId: id.nullable(),
  body: z.string(),
  notedOn: date,
  ...registration,
});
