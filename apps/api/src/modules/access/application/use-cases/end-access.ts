import type { DatabaseAccess } from '../../../../platform/database';
import { cancelInvitations } from '../queries/cancel-invitations';

type EndAccessResult = { ok: true } | { ok: false; error: 'NOT_A_MEMBER' };

/** Closes every phone of a person on a farm. The membership stays: it is the author of records. */
export class EndAccess {
  private readonly database: DatabaseAccess;

  constructor(database: DatabaseAccess) {
    this.database = database;
  }

  async execute({ farmId, userId }: { farmId: string; userId: string }): Promise<EndAccessResult> {
    return this.database.transaction(async (tx) => {
      // Invitations first: this waits for a sign-in in progress, and then its session is seen.
      const member = await cancelInvitations(tx, { farmId, userId });
      if (!member) return { ok: false, error: 'NOT_A_MEMBER' };

      await tx.query('DELETE FROM sessions WHERE farm_id = $1 AND user_id = $2', [farmId, userId]);
      return { ok: true };
    });
  }
}
