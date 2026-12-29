import type { PullResponse } from '@family-herd/contracts/sync';

import type { DatabaseAccess } from '../../../../platform/database';

/** The farm and everyone who may be the author of a record, even if their access ended. */
export class ReadFarm {
  private readonly database: DatabaseAccess;

  constructor(database: DatabaseAccess) {
    this.database = database;
  }

  async execute({ farmId }: { farmId: string }): Promise<Pick<PullResponse, 'farm' | 'members'>> {
    const farms = await this.database.query<{ id: string; name: string }>(
      'SELECT id, name FROM farms WHERE id = $1',
      [farmId],
    );
    const [farm] = farms.rows;
    // The id comes from a session, which cannot exist without its farm.
    if (!farm) throw new Error(`Farm ${farmId} does not exist`);

    const members = await this.database.query<{ id: string; name: string }>(
      `SELECT users.id, users.name
         FROM memberships
         JOIN users ON users.id = memberships.user_id
        WHERE memberships.farm_id = $1
        ORDER BY users.name, users.id`,
      [farmId],
    );
    return { farm, members: members.rows };
  }
}
