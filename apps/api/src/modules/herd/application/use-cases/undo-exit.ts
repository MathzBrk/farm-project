import { undoExit } from '@family-herd/domain/herd';

import type { DatabaseAccess } from '../../../../platform/database';
import type { OperationContext, OperationOutcome } from '../../herd.module';
import { applied, type Operation, processOnce, rejected } from '../operation';
import { lockAnimal } from '../queries/lock-animal';
import { saveAnimalWithEarTag } from '../queries/save-animal';

export class UndoExit {
  private readonly database: DatabaseAccess;

  constructor(database: DatabaseAccess) {
    this.database = database;
  }

  async execute(
    { id, data: { animalId, exitRegisteredAt } }: Operation<'undoExit'>,
    { farmId }: OperationContext,
  ): Promise<OperationOutcome> {
    return this.database.transaction((tx) =>
      processOnce(tx, farmId, id, async () => {
        const animal = await lockAnimal(tx, farmId, animalId);
        if (!animal) return rejected('RECORD_NOT_FOUND');
        if (!animal.exit) return applied();
        // Another exit was recorded after this one was undone: it stays.
        const isAnother = exitRegisteredAt && exitRegisteredAt !== animal.exit.registeredAt;
        if (isAnother) return applied();

        // While it was away, another animal may have received its ear tag.
        return applied(await saveAnimalWithEarTag(tx, farmId, undoExit(animal), null));
      }),
    );
  }
}
