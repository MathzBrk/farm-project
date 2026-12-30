import type { DatabaseAccess } from '../../../../platform/database';
import type { OperationContext, OperationOutcome } from '../../herd.module';
import { applied, type Operation, processOnce } from '../operation';

/** Any person of the farm can change its name. The last one to arrive stays, without an author. */
export class RenameFarm {
  private readonly database: DatabaseAccess;

  constructor(database: DatabaseAccess) {
    this.database = database;
  }

  async execute(
    { id, data: { name } }: Operation<'renameFarm'>,
    { farmId }: OperationContext,
  ): Promise<OperationOutcome> {
    return this.database.transaction((tx) =>
      processOnce(tx, farmId, id, async () => {
        await tx.query('UPDATE farms SET name = $2 WHERE id = $1', [farmId, name]);
        return applied();
      }),
    );
  }
}
