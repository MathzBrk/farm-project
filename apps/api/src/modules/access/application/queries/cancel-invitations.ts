import type { Database } from '../../../../platform/database';

/**
 * Deletes the invitations of a member; returns false when the person is not one. It locks the
 * membership until the transaction ends, so a new invitation and the end of an access wait for
 * each other. NO KEY, so it does not block a sign-in, which only refers to the membership.
 */
export async function cancelInvitations(
  database: Pick<Database, 'query'>,
  { farmId, userId }: { farmId: string; userId: string },
): Promise<boolean> {
  const member = await database.query(
    'SELECT user_id FROM memberships WHERE farm_id = $1 AND user_id = $2 FOR NO KEY UPDATE',
    [farmId, userId],
  );
  if (member.rowCount === 0) return false;

  await database.query('DELETE FROM invitations WHERE farm_id = $1 AND user_id = $2', [
    farmId,
    userId,
  ]);
  return true;
}
