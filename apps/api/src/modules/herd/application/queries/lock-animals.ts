import type { Database } from '../../../../platform/database';

/**
 * A second operation on the same animals waits here, then reads what the first one saved.
 * Lock a cow before her calves: with a single order, two operations never wait for each other.
 */
export async function lockAnimals(
  tx: Pick<Database, 'query'>,
  farmId: string,
  animalIds: readonly string[],
): Promise<void> {
  await tx.query(
    'SELECT id FROM animals WHERE farm_id = $1 AND id = ANY($2) ORDER BY id FOR UPDATE',
    [farmId, animalIds],
  );
}
