import { updateAnimal } from '@family-herd/domain/herd';

import type { DatabaseAccess } from '../../../../platform/database';
import type { OperationContext, OperationOutcome } from '../../herd.module';
import { applied, type Operation, processOnce, rejected } from '../operation';
import { lockAnimalRecords } from '../queries/lock-animal-records';
import { lockAnimals } from '../queries/lock-animals';
import { readAnimals } from '../queries/read-records';
import { saveAnimalWithEarTag } from '../queries/save-animal';

/** Each new attempt needs one more change of the mother in the same instant. */
const ATTEMPTS = 3;

export class UpdateAnimal {
  private readonly database: DatabaseAccess;

  constructor(database: DatabaseAccess) {
    this.database = database;
  }

  async execute(
    operation: Operation<'updateAnimal'>,
    context: OperationContext,
  ): Promise<OperationOutcome> {
    for (let attempt = 1; attempt <= ATTEMPTS; attempt += 1) {
      const outcome = await this.update(operation, context);
      if (outcome) return outcome;
    }
    // Nothing was saved, and the phone sends it again.
    throw new Error('The mother of the animal kept changing during the update');
  }

  /**
   * Null, before any write, when someone else changed the mother before the animal was locked.
   * Locking her now, after her calf, could deadlock with an operation that has her and waits for
   * the calf. The next attempt locks her first.
   */
  private async update(
    { id, data: { animalId, changes } }: Operation<'updateAnimal'>,
    { farmId, today }: OperationContext,
  ): Promise<OperationOutcome | null> {
    return this.database.transaction((tx) =>
      processOnce(tx, farmId, id, async () => {
        // The birth is checked against the mother, so neither the old nor the new one may change.
        const [before] = await readAnimals(tx, farmId, { ids: [animalId] });
        const mothers = [before?.motherId, changes.motherId].filter((id) => typeof id === 'string');
        await lockAnimals(tx, farmId, mothers);

        const records = await lockAnimalRecords(tx, farmId, animalId);
        if (!records) return rejected('RECORD_NOT_FOUND');
        const { motherId = records.animal.motherId } = changes;
        if (motherId && !mothers.includes(motherId)) return null;
        const locked = await readAnimals(tx, farmId, { ids: mothers });
        const mother = locked.find(({ id }) => id === motherId) ?? null;
        if (motherId !== null && !mother) return rejected('RECORD_NOT_FOUND');

        const updated = updateAnimal(records, changes, { mother, today });
        if (!updated.ok) return rejected(updated.error);
        return applied(
          await saveAnimalWithEarTag(tx, farmId, updated.value, records.animal.earTag),
        );
      }),
    );
  }
}
