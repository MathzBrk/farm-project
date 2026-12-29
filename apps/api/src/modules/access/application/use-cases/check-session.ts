import type { DatabaseAccess } from '../../../../platform/database';
import type { Session } from '../../../../platform/session';
import { hashOf } from '../secrets';

/** Tells who a session token belongs to, or undefined when it does not work any more. */
export class CheckSession {
  private readonly database: DatabaseAccess;

  constructor(database: DatabaseAccess) {
    this.database = database;
  }

  async execute({ token }: { token: string }): Promise<Session | undefined> {
    const tokenHash = hashOf(token);
    const { rows } = await this.database.query<{
      farm_id: string;
      user_id: string;
      unmarked: boolean;
    }>(
      `SELECT farm_id, user_id, last_used_at < now() - interval '1 day' AS unmarked
         FROM sessions
        WHERE token_hash = $1 AND last_used_at > now() - interval '180 days'`,
      [tokenHash],
    );
    const [session] = rows;
    if (!session) return undefined;

    // Once a day is enough to know that the phone is in use, and spares a write per request.
    if (session.unmarked) {
      await this.database.query(
        'UPDATE sessions SET last_used_at = now() WHERE farm_id = $1 AND token_hash = $2',
        [session.farm_id, tokenHash],
      );
    }
    return { userId: session.user_id, farmId: session.farm_id };
  }
}
