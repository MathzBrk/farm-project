import { undoExit } from '@family-herd/domain/herd';

import type { Database } from '../../../../platform/database';
import type { OperationContext, OperationOutcome } from '../../herd.module';
import { applied, type Operation, rejected } from '../operation';
import { lockAnimals } from '../queries/lock-animals';
import { readAnimals } from '../queries/read-records';
import { saveAnimalWithEarTag } from '../queries/save-animal';

export class UndoExit {
  private readonly database: Database;

  constructor(database: Database) {
    this.database = database;
  }

  async execute(
    { data: { animalId, exitRegisteredAt } }: Operation<'undoExit'>,
    { farmId }: OperationContext,
  ): Promise<OperationOutcome> {
    return this.database.transaction(async (tx) => {
      await lockAnimals(tx, farmId, [animalId]);
      const [animal] = await readAnimals(tx, farmId, { ids: [animalId] });
      if (!animal) return rejected('RECORD_NOT_FOUND');
      if (!animal.exit) return applied();
      // Another exit was recorded after this one was undone: it stays.
      const isAnother = exitRegisteredAt && exitRegisteredAt !== animal.exit.registeredAt;
      if (isAnother) return applied();

      // While it was away, another animal may have received its ear tag.
      return applied(await saveAnimalWithEarTag(tx, farmId, undoExit(animal), null));
    });
  }
}
