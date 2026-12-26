import type { Animal } from '@family-herd/domain/herd';

import type { Database } from '../../../../platform/database';
import type { Warnings } from '../operation';

/**
 * Adds an animal to the herd, without its ear tag when another one on the farm has it.
 * Returns null, and saves nothing, when the id is already in use, even on another farm.
 */
export async function insertAnimal(
  tx: Pick<Database, 'query'>,
  farmId: string,
  animal: Animal,
): Promise<Warnings | null> {
  if (await tryInsert(tx, farmId, animal)) return [];
  if (animal.earTag === null) return null;
  // Either the ear tag or the id is taken. Without the tag, only the id can still be refused.
  const saved = await tryInsert(tx, farmId, { ...animal, earTag: null });
  return saved ? [{ code: 'EAR_TAG_TAKEN', animalId: animal.id }] : null;
}

async function tryInsert(
  tx: Pick<Database, 'query'>,
  farmId: string,
  animal: Animal,
): Promise<boolean> {
  const { rowCount } = await tx.query(
    `INSERT INTO animals (farm_id, id, name, ear_tag, sex, breed, born_on, mother_id, calving_id,
       father_name, registered_by, registered_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
     ON CONFLICT DO NOTHING`,
    [
      farmId,
      animal.id,
      animal.name,
      animal.earTag,
      animal.sex,
      animal.breed,
      animal.bornOn,
      animal.motherId,
      animal.calvingId,
      animal.fatherName,
      animal.registeredBy,
      animal.registeredAt,
    ],
  );
  return rowCount === 1;
}
