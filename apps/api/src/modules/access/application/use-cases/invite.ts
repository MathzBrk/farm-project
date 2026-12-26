import type { Database } from '../../../../platform/database';
import { hashOf, newCode, newToken } from '../secrets';

type InviteResult = { ok: true; link: string; code: string } | { ok: false; error: 'NOT_A_MEMBER' };

/** Creates a link and a code for one person, and cancels the ones they had before. */
export class Invite {
  private readonly database: Database;
  private readonly appUrl: string;

  constructor(database: Database, appUrl: string) {
    this.database = database;
    this.appUrl = appUrl;
  }

  async execute({ farmId, userId }: { farmId: string; userId: string }): Promise<InviteResult> {
    const token = newToken();
    const code = newCode();

    const invited = await this.database.transaction(async (tx) => {
      // The lock makes a second invitation wait and cancel this one. NO KEY, so it does not
      // block a sign-in, which only refers to the membership.
      const member = await tx.query(
        'SELECT user_id FROM memberships WHERE farm_id = $1 AND user_id = $2 FOR NO KEY UPDATE',
        [farmId, userId],
      );
      if (member.rowCount === 0) return false;

      await tx.query('DELETE FROM invitations WHERE farm_id = $1 AND user_id = $2', [
        farmId,
        userId,
      ]);
      await tx.query(
        `INSERT INTO invitations (id, farm_id, user_id, link_hash, code_hash, expires_at)
         VALUES (uuidv7(), $1, $2, $3, $4, now() + interval '7 days')`,
        [farmId, userId, hashOf(token), hashOf(code)],
      );
      return true;
    });

    if (!invited) return { ok: false, error: 'NOT_A_MEMBER' };
    return {
      ok: true,
      // Browsers never send what follows the #, so the token stays out of every server's logs
      // and a message preview cannot use it up.
      link: `${this.appUrl}/entrar#${token}`,
      code: `${code.slice(0, 4)}-${code.slice(4)}`,
    };
  }
}
