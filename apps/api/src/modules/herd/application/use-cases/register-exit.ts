import { registerExit } from '@family-herd/domain/herd';

import type { DatabaseAccess } from '../../../../platform/database';
import type { OperationContext, OperationOutcome } from '../../herd.module';
import { applied, type Operation, processOnce, recordingOf, rejected } from '../operation';
import { lockAnimalRecords } from '../queries/lock-animal-records';
import { saveAnimal } from '../queries/save-animal';

export class RegisterExit {
  private readonly database: DatabaseAccess;

  constructor(database: DatabaseAccess) {
    this.database = database;
  }

  async execute(
    operation: Operation<'registerExit'>,
    context: OperationContext,
  ): Promise<OperationOutcome> {
    const { data, registeredAt } = operation;
    const { farmId } = context;
    return this.database.transaction((tx) =>
      processOnce(tx, farmId, operation.id, async () => {
        const records = await lockAnimalRecords(tx, farmId, data.animalId);
        if (!records) return rejected('RECORD_NOT_FOUND');
        // An exit has no id: the same instant is the same exit, sent again.
        if (records.animal.exit?.registeredAt === registeredAt) return applied();

        const animal = registerExit(records, data, recordingOf(operation, context));
        if (!animal.ok) return rejected(animal.error);
        await saveAnimal(tx, farmId, animal.value);
        return applied();
      }),
    );
  }
}
