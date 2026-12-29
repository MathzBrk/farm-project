import type { Database } from '../../../../platform/database';
import type { OperationOutcome } from '../../herd.module';
import { applied, rejected } from '../operation';

const FIND = {
  animal: `SELECT id AS "animalId", voided_at IS NOT NULL AS voided
    FROM animals WHERE farm_id = $1 AND id = $2`,
  insemination: `SELECT animal_id AS "animalId", voided_at IS NOT NULL AS voided
    FROM inseminations WHERE farm_id = $1 AND id = $2`,
  pregnancy: `SELECT animal_id AS "animalId", voided_at IS NOT NULL AS voided
    FROM pregnancies WHERE farm_id = $1 AND id = $2`,
  pregnancyLoss: `SELECT animal_id AS "animalId", voided_at IS NOT NULL AS voided
    FROM pregnancy_losses WHERE farm_id = $1 AND id = $2`,
  calving: `SELECT animal_id AS "animalId", voided_at IS NOT NULL AS voided
    FROM calvings WHERE farm_id = $1 AND id = $2`,
  weaning: `SELECT calf_id AS "animalId", voided_at IS NOT NULL AS voided
    FROM weanings WHERE farm_id = $1 AND id = $2`,
  photo: `SELECT animal_id AS "animalId", voided_at IS NOT NULL AS voided
    FROM animal_photos WHERE farm_id = $1 AND id = $2`,
  note: `SELECT animal_id AS "animalId", voided_at IS NOT NULL AS voided
    FROM notes WHERE farm_id = $1 AND id = $2`,
} as const;

/** The animal a record is about. Also finds undone records, which every other query leaves out. */
// A note about the farm, without an animal, cannot be recorded yet.
export type FoundRecord = { animalId: string; voided: boolean };

export async function findRecord(
  tx: Pick<Database, 'query'>,
  farmId: string,
  recordType: keyof typeof FIND,
  recordId: string,
): Promise<FoundRecord | undefined> {
  const { rows } = await tx.query<FoundRecord>(FIND[recordType], [farmId, recordId]);
  return rows[0];
}

/**
 * What to answer when an insert saved nothing because the id is in use: another operation saved
 * the same record in the meantime, or the id belongs to another farm. The same operation sent
 * twice does not get here, because of `processOnce`.
 */
export async function unsavedOutcome(
  tx: Pick<Database, 'query'>,
  farmId: string,
  recordType: keyof typeof FIND,
  recordId: string,
): Promise<OperationOutcome> {
  const saved = await findRecord(tx, farmId, recordType, recordId);
  return saved ? applied() : rejected('INVALID_OPERATION');
}
