import { randomUUID } from 'node:crypto';

import type { SyncOperation } from '@family-herd/contracts/sync';

import type { Database } from '../../src/platform/database';
import { insertRecord, type Member } from './records';

type Row = Record<string, unknown>;
type OperationOf<T extends SyncOperation['type']> = Extract<SyncOperation, { type: T }>;

export const TODAY = '2026-12-26';
export const REGISTERED_AT = '2026-12-25T18:30:15.123Z';

/** An operation as the phone sends it, with a new id. */
export const anOperation = <T extends SyncOperation['type']>(
  type: T,
  data: OperationOf<T>['data'],
  registeredAt = REGISTERED_AT,
) => ({ id: randomUUID(), type, registeredAt, data }) as OperationOf<T>;

/** Who is asking: a person of the farm, on `TODAY`. */
export const contextOf = (member: Member) => ({ ...member, today: TODAY });

/** The data of `registerAnimal` when only the sex is known. */
export const aNewAnimal = (
  data: Partial<OperationOf<'registerAnimal'>['data']> = {},
): OperationOf<'registerAnimal'>['data'] => ({
  animalId: randomUUID(),
  name: null,
  earTag: null,
  sex: 'F',
  breed: null,
  bornOn: null,
  motherId: null,
  calvingId: null,
  fatherName: null,
  ...data,
});

export const insertCalving = (database: Database, member: Member, cowId: string, row: Row = {}) =>
  insertRecord(database, 'calvings', member, {
    animal_id: cowId,
    occurred_on: '2026-10-20',
    ...row,
  });

export const insertInsemination = (
  database: Database,
  member: Member,
  cowId: string,
  row: Row = {},
) =>
  insertRecord(database, 'inseminations', member, {
    animal_id: cowId,
    occurred_on: '2026-01-10',
    ...row,
  });

/** A pregnancy of the inseminated cow. */
export async function insertPregnancy(
  database: Database,
  member: Member,
  inseminationId: string,
  row: Row = {},
): Promise<string> {
  const { animal_id } = await rowOf(database, 'inseminations', inseminationId);
  return insertRecord(database, 'pregnancies', member, {
    animal_id,
    insemination_id: inseminationId,
    confirmed_on: '2026-03-10',
    ...row,
  });
}

/** A loss of the pregnancy, by the same cow. */
export async function insertPregnancyLoss(
  database: Database,
  member: Member,
  pregnancyId: string,
  row: Row = {},
): Promise<string> {
  const { animal_id } = await rowOf(database, 'pregnancies', pregnancyId);
  return insertRecord(database, 'pregnancy_losses', member, {
    animal_id,
    pregnancy_id: pregnancyId,
    occurred_on: '2026-05-10',
    ...row,
  });
}

/** One of the calves of `registerCalving` when only the sex is known. */
export const aNewCalf = (
  data: Partial<OperationOf<'registerCalving'>['data']['calves'][number]> = {},
) => ({
  animalId: randomUUID(),
  name: null,
  earTag: null,
  sex: 'F' as const,
  breed: null,
  ...data,
});

export const insertWeaning = (database: Database, member: Member, calfId: string, row: Row = {}) =>
  insertRecord(database, 'weanings', member, {
    calf_id: calfId,
    occurred_on: '2025-08-10',
    ...row,
  });

/** A photo that is still only on the phone. */
export const insertPhoto = (database: Database, member: Member, animalId: string, row: Row = {}) =>
  insertRecord(database, 'animal_photos', member, {
    animal_id: animalId,
    storage_key: randomUUID(),
    taken_on: '2026-07-12',
    ...row,
  });

export const insertNote = (database: Database, member: Member, animalId: string, row: Row = {}) =>
  insertRecord(database, 'notes', member, {
    animal_id: animalId,
    body: 'Vacinada',
    noted_on: '2026-07-12',
    ...row,
  });

/** The columns of an animal that was sold. */
export const soldOn = (member: Member, leftOn: string): Row => ({
  left_on: leftOn,
  exit_reason: 'sold',
  exit_registered_by: member.userId,
  exit_registered_at: '2026-12-01T10:00:00.000Z',
});

export const voidedBy = (member: Member): Row => ({
  voided_at: '2026-12-02T10:00:00.000Z',
  voided_by: member.userId,
});

/** Every row of a table, of any farm, in the order they were saved. Dates come as text. */
export async function rowsOf(database: Database, table: string): Promise<Row[]> {
  const { rows } = await database.query<{ row: Row }>(
    `SELECT to_jsonb(t) AS row FROM ${table} t ORDER BY created_at, id`,
  );
  return rows.map(({ row }) => row);
}

/** One row, as text dates and plain numbers. */
export async function rowOf(database: Database, table: string, id: string): Promise<Row> {
  const { rows } = await database.query<{ row: Row }>(
    `SELECT to_jsonb(t) AS row FROM ${table} t WHERE id = $1`,
    [id],
  );
  if (!rows[0]) throw new Error(`No row ${id} in ${table}`);
  return rows[0].row;
}

/** Makes a photo the cover of the farm, as a confirmed upload does. */
export async function setFarmCover(
  database: Database,
  { farmId }: Member,
  photoId: string,
): Promise<void> {
  await database.query('UPDATE farms SET cover_photo_key = $2 WHERE id = $1', [
    farmId,
    `${farmId}/farm/${photoId}`,
  ]);
}
