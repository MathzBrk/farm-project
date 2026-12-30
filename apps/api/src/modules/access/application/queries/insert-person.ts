import type { Database } from '../../../../platform/database';

/**
 * Saves a person and their membership of the farm, and returns the id of the person. These are
 * two statements, so it runs inside a transaction.
 */
export async function insertPerson(
  tx: Pick<Database, 'query'>,
  { farmId, name }: { farmId: string; name: string },
): Promise<string> {
  const { rows } = await tx.query<{ id: string }>(
    'INSERT INTO users (id, name) VALUES (uuidv7(), $1) RETURNING id',
    [name],
  );
  const [person] = rows;
  if (!person) throw new Error('The person was not saved');
  await tx.query('INSERT INTO memberships (farm_id, user_id) VALUES ($1, $2)', [farmId, person.id]);
  return person.id;
}
