import type { DatabaseAccess } from '../../../../platform/database';
import { insertPerson } from '../queries/insert-person';

type AddPersonResult =
  { ok: true; userId: string } | { ok: false; error: 'BLANK_NAME' | 'FARM_NOT_FOUND' };

/** Saves a person and their membership of the farm together. */
export class AddPerson {
  private readonly database: DatabaseAccess;

  constructor(database: DatabaseAccess) {
    this.database = database;
  }

  async execute(input: { farmId: string; name: string }): Promise<AddPersonResult> {
    const name = input.name.trim();
    if (name === '') return { ok: false, error: 'BLANK_NAME' };

    return this.database.transaction(async (tx) => {
      const farm = await tx.query('SELECT id FROM farms WHERE id = $1', [input.farmId]);
      if (farm.rowCount === 0) return { ok: false, error: 'FARM_NOT_FOUND' };

      return { ok: true, userId: await insertPerson(tx, { farmId: input.farmId, name }) };
    });
  }
}
