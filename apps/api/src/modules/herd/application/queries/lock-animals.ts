import type { Database } from '../../../../platform/database';

/**
 * A second operation on the same animals waits here, then reads what the first one saved.
 * Lock a cow before her calves: with one order, two operations rarely wait for each other. When
 * they still do, PostgreSQL cancels one, and the phone sends it again.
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
