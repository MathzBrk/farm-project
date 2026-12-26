import type { Animal, Exit } from '@family-herd/domain/herd';

import type { Database } from '../../../../platform/database';
import type { Warnings } from '../operation';

/** Saves an animal that is locked. */
export async function saveAnimal(
  tx: Pick<Database, 'query'>,
  farmId: string,
  animal: Animal,
): Promise<void> {
  await tx.query(
    `UPDATE animals
     SET name = $3, ear_tag = $4, sex = $5, breed = $6, born_on = $7, mother_id = $8,
       father_name = $9, left_on = $10, exit_reason = $11, sale_price = $12::numeric / 100,
       buyer = $13, death_cause = $14, exit_registered_by = $15, exit_registered_at = $16,
       cover_photo_id = $17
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
      ...exitColumns(animal.exit),
      animal.coverPhotoId,
    ],
  );
}

/**
 * Same, for a change that may bring an ear tag another animal on the farm has: then
 * everything else is saved, with `otherEarTag` in its place.
 */
export async function saveAnimalWithEarTag(
  tx: Pick<Database, 'query'>,
  farmId: string,
  animal: Animal,
  otherEarTag: string | null,
): Promise<Warnings> {
  // A refused statement would cancel the whole transaction; this one is undone alone.
  await tx.query('SAVEPOINT ear_tag');
  try {
    await saveAnimal(tx, farmId, animal);
    return [];
  } catch (error) {
    if (!isEarTagTaken(error)) throw error;
    await tx.query('ROLLBACK TO SAVEPOINT ear_tag');
    await saveAnimal(tx, farmId, { ...animal, earTag: otherEarTag });
    return [{ code: 'EAR_TAG_TAKEN', animalId: animal.id }];
  }
}

const isEarTagTaken = (error: unknown) =>
  error instanceof Error &&
  'constraint' in error &&
  error.constraint === 'animals_farm_id_ear_tag_key';

/** In the order of the statement, from `left_on` to `exit_registered_at`. */
function exitColumns(exit: Exit | null): (string | number | null)[] {
  if (!exit) return [null, null, null, null, null, null, null];
  const [salePriceInCents, buyer, deathCause] =
    exit.reason === 'sold'
      ? [exit.salePriceInCents, exit.buyer, null]
      : [null, null, exit.deathCause];
  return [
    exit.leftOn,
    exit.reason,
    salePriceInCents,
    buyer,
    deathCause,
    exit.registeredBy,
    exit.registeredAt,
  ];
}
