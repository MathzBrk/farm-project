import type { DatabaseAccess } from '../../../../platform/database';
import { insertFarm } from '../queries/insert-farm';
import { insertInvitation, type Invitation } from '../queries/insert-invitation';
import { insertPerson } from '../queries/insert-person';

type InvitedPerson = Invitation & { userId: string; name: string };

type SetUpFarmResult =
  | { ok: true; farmId: string; people: InvitedPerson[] }
  | { ok: false; error: 'BLANK_NAME' | 'FARM_EXISTS' };

/**
 * Creates a farm, its people and an invitation for each of them, all or nothing. It has no
 * `farmId` because the farm does not exist yet. It refuses a name already used by a farm, so
 * repeating the command by mistake is refused while the farm keeps its name.
 */
export class SetUpFarm {
  private readonly database: DatabaseAccess;
  private readonly appUrl: string;

  constructor(database: DatabaseAccess, appUrl: string) {
    this.database = database;
    this.appUrl = appUrl;
  }

  async execute(input: { name: string; people: string[] }): Promise<SetUpFarmResult> {
    const farmName = input.name.trim();
    const names = input.people.map((name) => name.trim());
    if ([farmName, ...names].includes('')) return { ok: false, error: 'BLANK_NAME' };

    return this.database.transaction(async (tx) => {
      const existing = await tx.query('SELECT id FROM farms WHERE lower(name) = lower($1)', [
        farmName,
      ]);
      if (existing.rowCount !== 0) return { ok: false, error: 'FARM_EXISTS' };

      const farmId = await insertFarm(tx, farmName);
      const people: InvitedPerson[] = [];
      for (const name of names) {
        const userId = await insertPerson(tx, { farmId, name });
        const invitation = await insertInvitation(tx, { farmId, userId, appUrl: this.appUrl });
        people.push({ userId, name, ...invitation });
      }
      return { ok: true, farmId, people };
    });
  }
}
