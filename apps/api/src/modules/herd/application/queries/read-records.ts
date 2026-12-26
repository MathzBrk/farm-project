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

import type { Database } from '../../../../platform/database';

// The records of a farm that were not undone, as the domain and the contracts describe them.
// Dates and instants leave PostgreSQL as text: `pg` would read a date in the server's time zone.

const REGISTRATION = `registered_by AS "registeredBy",
  to_char(registered_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "registeredAt"`;

const EXIT = `CASE WHEN left_on IS NOT NULL THEN jsonb_build_object(
    'reason', exit_reason,
    'leftOn', left_on::text,
    'registeredBy', exit_registered_by,
    'registeredAt',
    to_char(exit_registered_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
  ) || CASE exit_reason
    WHEN 'sold' THEN
      jsonb_build_object('salePriceInCents', (sale_price * 100)::bigint, 'buyer', buyer)
    ELSE jsonb_build_object('deathCause', death_cause)
  END END AS exit`;

/** Without `ids` or `motherIds`, the whole farm. */
type AnimalFilter = { ids?: readonly string[]; motherIds?: readonly string[] };

export async function readAnimals(
  tx: Pick<Database, 'query'>,
  farmId: string,
  { ids, motherIds }: AnimalFilter = {},
): Promise<Animal[]> {
  const { rows } = await tx.query<Animal>(
    `SELECT id, name, ear_tag AS "earTag", sex, breed, born_on::text AS "bornOn",
       mother_id AS "motherId", calving_id AS "calvingId", father_name AS "fatherName",
       cover_photo_id AS "coverPhotoId", ${EXIT}, ${REGISTRATION}
     FROM animals
     WHERE farm_id = $1 AND voided_at IS NULL
       AND ($2::uuid[] IS NULL OR id = ANY($2))
       AND ($3::uuid[] IS NULL OR mother_id = ANY($3))
     ORDER BY id`,
    [farmId, ids, motherIds],
  );
  return rows;
}

/** Without `ids` or `animalIds`, the whole farm. */
type RecordFilter = { ids?: readonly string[]; animalIds?: readonly string[] };

export async function readCalvings(
  tx: Pick<Database, 'query'>,
  farmId: string,
  { ids, animalIds }: RecordFilter = {},
): Promise<Calving[]> {
  const { rows } = await tx.query<Calving>(
    `SELECT id, animal_id AS "cowId", insemination_id AS "inseminationId",
       occurred_on::text AS "occurredOn", stillborn_count AS "stillbornCount", ${REGISTRATION}
     FROM calvings
     WHERE farm_id = $1 AND voided_at IS NULL
       AND ($2::uuid[] IS NULL OR id = ANY($2))
       AND ($3::uuid[] IS NULL OR animal_id = ANY($3))
     ORDER BY id`,
    [farmId, ids, animalIds],
  );
  return rows;
}

export async function readInseminations(
  tx: Pick<Database, 'query'>,
  farmId: string,
  { ids, animalIds }: RecordFilter = {},
): Promise<Insemination[]> {
  const { rows } = await tx.query<Insemination>(
    `SELECT id, animal_id AS "cowId", father_name AS "fatherName",
       occurred_on::text AS "occurredOn", ${REGISTRATION}
     FROM inseminations
     WHERE farm_id = $1 AND voided_at IS NULL
       AND ($2::uuid[] IS NULL OR id = ANY($2))
       AND ($3::uuid[] IS NULL OR animal_id = ANY($3))
     ORDER BY id`,
    [farmId, ids, animalIds],
  );
  return rows;
}

export async function readPregnancies(
  tx: Pick<Database, 'query'>,
  farmId: string,
  { ids, animalIds }: RecordFilter = {},
): Promise<Pregnancy[]> {
  const { rows } = await tx.query<Pregnancy>(
    `SELECT id, animal_id AS "cowId", insemination_id AS "inseminationId",
       confirmed_on::text AS "confirmedOn", ${REGISTRATION}
     FROM pregnancies
     WHERE farm_id = $1 AND voided_at IS NULL
       AND ($2::uuid[] IS NULL OR id = ANY($2))
       AND ($3::uuid[] IS NULL OR animal_id = ANY($3))
     ORDER BY id`,
    [farmId, ids, animalIds],
  );
  return rows;
}

export async function readPregnancyLosses(
  tx: Pick<Database, 'query'>,
  farmId: string,
  { ids, animalIds }: RecordFilter = {},
): Promise<PregnancyLoss[]> {
  const { rows } = await tx.query<PregnancyLoss>(
    `SELECT id, animal_id AS "cowId", pregnancy_id AS "pregnancyId",
       occurred_on::text AS "occurredOn", ${REGISTRATION}
     FROM pregnancy_losses
     WHERE farm_id = $1 AND voided_at IS NULL
       AND ($2::uuid[] IS NULL OR id = ANY($2))
       AND ($3::uuid[] IS NULL OR animal_id = ANY($3))
     ORDER BY id`,
    [farmId, ids, animalIds],
  );
  return rows;
}

export async function readWeanings(
  tx: Pick<Database, 'query'>,
  farmId: string,
  { ids, animalIds }: RecordFilter = {},
): Promise<Weaning[]> {
  const { rows } = await tx.query<Weaning>(
    `SELECT id, calf_id AS "calfId", occurred_on::text AS "occurredOn", ${REGISTRATION}
     FROM weanings
     WHERE farm_id = $1 AND voided_at IS NULL
       AND ($2::uuid[] IS NULL OR id = ANY($2))
       AND ($3::uuid[] IS NULL OR calf_id = ANY($3))
     ORDER BY id`,
    [farmId, ids, animalIds],
  );
  return rows;
}

export async function readPhotos(
  tx: Pick<Database, 'query'>,
  farmId: string,
  { ids, animalIds }: RecordFilter = {},
): Promise<AnimalPhoto[]> {
  const { rows } = await tx.query<AnimalPhoto>(
    `SELECT id, animal_id AS "animalId", taken_on::text AS "takenOn",
       to_char(uploaded_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "uploadedAt", ${REGISTRATION}
     FROM animal_photos
     WHERE farm_id = $1 AND voided_at IS NULL
       AND ($2::uuid[] IS NULL OR id = ANY($2))
       AND ($3::uuid[] IS NULL OR animal_id = ANY($3))
     ORDER BY id`,
    [farmId, ids, animalIds],
  );
  return rows;
}

export async function readNotes(
  tx: Pick<Database, 'query'>,
  farmId: string,
  { ids, animalIds }: RecordFilter = {},
): Promise<Note[]> {
  const { rows } = await tx.query<Note>(
    `SELECT id, animal_id AS "animalId", body, noted_on::text AS "notedOn", ${REGISTRATION}
     FROM notes
     WHERE farm_id = $1 AND voided_at IS NULL
       AND ($2::uuid[] IS NULL OR id = ANY($2))
       AND ($3::uuid[] IS NULL OR animal_id = ANY($3))
     ORDER BY id`,
    [farmId, ids, animalIds],
  );
  return rows;
}
