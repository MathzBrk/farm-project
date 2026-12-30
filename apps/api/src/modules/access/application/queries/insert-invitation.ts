import type { Database } from '../../../../platform/database';
import { hashOf, newCode, newToken } from '../secrets';

export type Invitation = { link: string; code: string };

/** Saves an invitation for a member and returns what to send them: only the hashes are kept. */
export async function insertInvitation(
  database: Pick<Database, 'query'>,
  { farmId, userId, appUrl }: { farmId: string; userId: string; appUrl: string },
): Promise<Invitation> {
  const token = newToken();
  const code = newCode();
  await database.query(
    `INSERT INTO invitations (id, farm_id, user_id, link_hash, code_hash, expires_at)
     VALUES (uuidv7(), $1, $2, $3, $4, now() + interval '7 days')`,
    [farmId, userId, hashOf(token), hashOf(code)],
  );
  return {
    // Browsers never send what follows the #, so the token stays out of every server's logs
    // and a message preview cannot use it up.
    link: `${appUrl}/entrar#${token}`,
    code: `${code.slice(0, 4)}-${code.slice(4)}`,
  };
}
