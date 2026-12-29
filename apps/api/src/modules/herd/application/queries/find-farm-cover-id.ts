import type { Database } from '../../../../platform/database';
import { farmCoverIdOf } from '../farm-cover-key';

/** The photo that the farm shows now. Null: the picture of the app. */
export async function findFarmCoverId(
  database: Pick<Database, 'query'>,
  farmId: string,
): Promise<string | null> {
  const { rows } = await database.query<{ key: string | null }>(
    'SELECT cover_photo_key AS key FROM farms WHERE id = $1',
    [farmId],
  );
  const key = rows[0]?.key;
  return key ? farmCoverIdOf(key) : null;
}
