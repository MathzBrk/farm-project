import type { Database } from '../../../../platform/database';

/** Saves a farm and returns its id. The caller has already checked the name. */
export async function insertFarm(database: Pick<Database, 'query'>, name: string): Promise<string> {
  const { rows } = await database.query<{ id: string }>(
    'INSERT INTO farms (id, name) VALUES (uuidv7(), $1) RETURNING id',
    [name],
  );
  const [farm] = rows;
  if (!farm) throw new Error('The farm was not saved');
  return farm.id;
}
