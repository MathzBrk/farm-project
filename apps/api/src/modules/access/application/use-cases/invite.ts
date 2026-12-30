import type { DatabaseAccess } from '../../../../platform/database';
import { cancelInvitations } from '../queries/cancel-invitations';
import { insertInvitation, type Invitation } from '../queries/insert-invitation';

type InviteResult = ({ ok: true } & Invitation) | { ok: false; error: 'NOT_A_MEMBER' };

/** Creates a link and a code for one person, and cancels the ones they had before. */
export class Invite {
  private readonly database: DatabaseAccess;
  private readonly appUrl: string;

  constructor(database: DatabaseAccess, appUrl: string) {
    this.database = database;
    this.appUrl = appUrl;
  }

  async execute({ farmId, userId }: { farmId: string; userId: string }): Promise<InviteResult> {
    const invitation = await this.database.transaction(async (tx) => {
      if (!(await cancelInvitations(tx, { farmId, userId }))) return null;
      return insertInvitation(tx, { farmId, userId, appUrl: this.appUrl });
    });

    if (!invitation) return { ok: false, error: 'NOT_A_MEMBER' };
    return { ok: true, ...invitation };
  }
}
