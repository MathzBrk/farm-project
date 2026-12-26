import type { Animal } from '@family-herd/domain/herd';

import type { Database } from '../../../../platform/database';
import type { Warnings } from '../operation';

/**
 * Saves an animal that is locked. When its ear tag is in use by another one on the farm,
 * everything else is saved, with `otherEarTag` in its place.
 */
export async function saveAnimal(
  tx: Pick<Database, 'query'>,
  farmId: string,
  animal: Animal,
  otherEarTag: string | null,
): Promise<Warnings> {
  // A refused statement would cancel the whole transaction; this one is undone alone.
  await tx.query('SAVEPOINT ear_tag');
  try {
    await updateRow(tx, farmId, animal);
    return [];
  } catch (error) {
    if (!isEarTagTaken(error)) throw error;
    await tx.query('ROLLBACK TO SAVEPOINT ear_tag');
    await updateRow(tx, farmId, { ...animal, earTag: otherEarTag });
    return [{ code: 'EAR_TAG_TAKEN', animalId: animal.id }];
  }
}

const isEarTagTaken = (error: unknown) =>
  error instanceof Error &&
  'constraint' in error &&
  error.constraint === 'animals_farm_id_ear_tag_key';

async function updateRow(
  tx: Pick<Database, 'query'>,
  farmId: string,
  animal: Animal,
): Promise<void> {
  await tx.query(
    `UPDATE animals
     SET name = $3, ear_tag = $4, sex = $5, breed = $6, born_on = $7, mother_id = $8,
       father_name = $9
     WHERE farm_id = $1 AND id = $2`,
    [
      farmId,
      animal.id,
      animal.name,
      animal.earTag,
      animal.sex,
      animal.breed,
      animal.bornOn,
      animal.motherId,
      animal.fatherName,
    ],
  );
}
