import type { DatabaseAccess } from '../../../../platform/database';
import { insertFarm } from '../queries/insert-farm';

type CreateFarmResult = { ok: true; farmId: string } | { ok: false; error: 'BLANK_NAME' };

/** Has no `farmId` in its input, because the farm does not exist yet. */
export class CreateFarm {
  private readonly database: DatabaseAccess;

  constructor(database: DatabaseAccess) {
    this.database = database;
  }

  async execute({ name }: { name: string }): Promise<CreateFarmResult> {
    const trimmed = name.trim();
    if (trimmed === '') return { ok: false, error: 'BLANK_NAME' };

    return { ok: true, farmId: await insertFarm(this.database, trimmed) };
  }
}
