import type { DatabaseAccess } from '../../../../platform/database';

type CreateFarmResult = { ok: true; farmId: string } | { ok: false; error: 'BLANK_NAME' };

/** The only use case without a `farmId`: the farm does not exist yet. */
export class CreateFarm {
  private readonly database: DatabaseAccess;

  constructor(database: DatabaseAccess) {
    this.database = database;
  }

  async execute({ name }: { name: string }): Promise<CreateFarmResult> {
    const trimmed = name.trim();
    if (trimmed === '') return { ok: false, error: 'BLANK_NAME' };

    const { rows } = await this.database.query<{ id: string }>(
      'INSERT INTO farms (id, name) VALUES (uuidv7(), $1) RETURNING id',
      [trimmed],
    );
    const [farm] = rows;
    if (!farm) throw new Error('The farm was not saved');
    return { ok: true, farmId: farm.id };
  }
}
