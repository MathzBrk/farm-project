import { z } from 'zod';

import { date, id, instant, sex } from './fields';

// Limits: a value the database cannot store would fail as a 500, and the phone would send the
// same batch forever. Such a value has to be refused here.

const MAX_TEXT = 200;
const MAX_NOTE = 5_000;
/** The largest value of a numeric(12, 2) column. */
const MAX_PRICE_IN_CENTS = 999_999_999_999;
const MAX_STILLBORN = 10;

const OLDEST_YEAR = '1900';
const notTooOld = (value: string) => value >= OLDEST_YEAR;
/** PostgreSQL text cannot hold the NUL character. */
const storable = (value: string) => !value.includes('\0');

const day = date.refine(notTooOld);
const moment = instant.refine(notTooOld);
/** Null means "not known". The domain trims it and reads a blank text as null. */
const text = z.string().max(MAX_TEXT).refine(storable).nullable();
const farmName = z.string().trim().min(1).max(MAX_TEXT).refine(storable);
const noteBody = z.string().trim().min(1).max(MAX_NOTE).refine(storable);

const eventType = z.enum(['insemination', 'pregnancy', 'pregnancyLoss', 'calving', 'weaning']);
const recordType = z.enum([...eventType.options, 'animal', 'photo', 'note']);

const newCalf = z.object({ animalId: id, name: text, earTag: text, sex, breed: text });

/** The same id twice would break the primary key. */
const hasDistinctAnimals = (data: { cowId: string; calves: { animalId: string }[] }) =>
  new Set([data.cowId, ...data.calves.map(({ animalId }) => animalId)]).size ===
  data.calves.length + 1;

const animalChanges = z.object({
  name: text.exactOptional(),
  earTag: text.exactOptional(),
  sex: sex.exactOptional(),
  breed: text.exactOptional(),
  bornOn: day.nullable().exactOptional(),
  motherId: id.nullable().exactOptional(),
  fatherName: text.exactOptional(),
});

const newExit = z.discriminatedUnion('reason', [
  z.object({
    animalId: id,
    leftOn: day,
    reason: z.literal('sold'),
    salePriceInCents: z.int().min(0).max(MAX_PRICE_IN_CENTS).nullable(),
    buyer: text,
  }),
  z.object({ animalId: id, leftOn: day, reason: z.literal('died'), deathCause: text }),
]);

/** The author and the farm are not here: they come from the session. */
const operation = <T extends string, D extends z.ZodType>(type: T, data: D) =>
  z.object({ id, type: z.literal(type), registeredAt: moment, data });

/** Everything the phone can ask the server to record. One operation is one transaction. */
export const operationSchema = z.discriminatedUnion('type', [
  operation(
    'registerAnimal',
    newCalf.extend({
      bornOn: day.nullable(),
      motherId: id.nullable(),
      calvingId: id.nullable(),
      fatherName: text,
    }),
  ),
  /** In `changes`, a missing field stays as it is and null clears it. */
  operation('updateAnimal', z.object({ animalId: id, changes: animalChanges })),
  operation('registerExit', newExit),
  /**
   * `exitRegisteredAt` is the `registeredAt` of the exit to undo. The app should always send it:
   * without it, an undo that arrives late also undoes an exit recorded after it.
   */
  operation('undoExit', z.object({ animalId: id, exitRegisteredAt: moment.exactOptional() })),
  operation(
    'registerInsemination',
    z.object({ inseminationId: id, cowId: id, fatherName: text, occurredOn: day }),
  ),
  operation(
    'registerPregnancy',
    z.object({ pregnancyId: id, cowId: id, inseminationId: id, confirmedOn: day }),
  ),
  operation(
    'registerPregnancyLoss',
    z.object({ pregnancyLossId: id, cowId: id, pregnancyId: id, occurredOn: day }),
  ),
  operation(
    'registerCalving',
    z
      .object({
        calvingId: id,
        cowId: id,
        inseminationId: id.nullable(),
        occurredOn: day,
        stillbornCount: z.int().min(0).max(MAX_STILLBORN),
        fatherName: text,
        calves: z.array(newCalf),
      })
      .refine(hasDistinctAnimals, { path: ['calves'] }),
  ),
  operation('registerWeaning', z.object({ weaningId: id, calfId: id, occurredOn: day })),
  operation('correctEventDate', z.object({ recordType: eventType, recordId: id, date: day })),
  operation('correctInseminationFather', z.object({ inseminationId: id, fatherName: text })),
  operation('registerPhoto', z.object({ photoId: id, animalId: id, takenOn: day })),
  /** Without a photo, the cover is the latest one. */
  operation('setCoverPhoto', z.object({ animalId: id, photoId: id.nullable() })),
  operation('registerNote', z.object({ noteId: id, animalId: id, body: noteBody, notedOn: day })),
  operation('updateNote', z.object({ noteId: id, body: noteBody, notedOn: day })),
  /** Undoes a record, or deletes a note or a photo. */
  operation('voidRecord', z.object({ recordType, recordId: id })),
  /** The last one to reach the server stays. */
  operation('renameFarm', z.object({ name: farmName })),
]);

export type SyncOperation = z.infer<typeof operationSchema>;
