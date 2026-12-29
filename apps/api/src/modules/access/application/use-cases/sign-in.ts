import type { SignInRequest, SignInResponse } from '@family-herd/contracts/access';

import type { DatabaseAccess } from '../../../../platform/database';
import { hashOf, newToken } from '../secrets';

// Checking and using are one statement: of two simultaneous requests, only one gets the row.
const USE_LINK = `
  UPDATE invitations SET link_used_at = now()
   WHERE link_hash = $1 AND link_used_at IS NULL AND expires_at > now()
  RETURNING farm_id, user_id`;
const USE_CODE = `
  UPDATE invitations SET code_used_at = now()
   WHERE code_hash = $1 AND code_used_at IS NULL AND expires_at > now()
  RETURNING farm_id, user_id`;

/**
 * Turns a link or a code into the session of a phone. Returns undefined when it is wrong,
 * expired, used or cancelled, without saying which. The farm comes from the invitation.
 */
export class SignIn {
  private readonly database: DatabaseAccess;

  constructor(database: DatabaseAccess) {
    this.database = database;
  }

  async execute(request: SignInRequest): Promise<SignInResponse | undefined> {
    const [use, secret] = 'link' in request ? [USE_LINK, request.link] : [USE_CODE, request.code];
    const token = newToken();

    return this.database.transaction(async (tx) => {
      const used = await tx.query<{ farm_id: string; user_id: string }>(use, [hashOf(secret)]);
      const [invitation] = used.rows;
      if (!invitation) return undefined;

      const ids = [invitation.farm_id, invitation.user_id];
      await tx.query(
        'INSERT INTO sessions (id, farm_id, user_id, token_hash) VALUES (uuidv7(), $1, $2, $3)',
        [...ids, hashOf(token)],
      );
      const names = await tx.query<{ person: string; farm: string }>(
        `SELECT users.name AS person, farms.name AS farm
           FROM memberships
           JOIN users ON users.id = memberships.user_id
           JOIN farms ON farms.id = memberships.farm_id
          WHERE memberships.farm_id = $1 AND memberships.user_id = $2`,
        ids,
      );
      const [name] = names.rows;
      if (!name) throw new Error('An invitation without a membership');
      return {
        token,
        person: { id: invitation.user_id, name: name.person },
        farm: { id: invitation.farm_id, name: name.farm },
      };
    });
  }
}
