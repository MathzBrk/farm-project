import type { Animal, Calving } from '@family-herd/domain/herd';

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
