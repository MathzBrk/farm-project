import { updateAnimal } from '@family-herd/domain/herd';

import type { Database } from '../../../../platform/database';
import type { OperationContext, OperationOutcome } from '../../herd.module';
import { applied, type Operation, rejected } from '../operation';
import { lockAnimalRecords } from '../queries/lock-animal-records';
import { lockAnimals } from '../queries/lock-animals';
import { readAnimals } from '../queries/read-records';
import { saveAnimalWithEarTag } from '../queries/save-animal';

export class UpdateAnimal {
  private readonly database: Database;

  constructor(database: Database) {
    this.database = database;
  }

  async execute(
    { data: { animalId, changes } }: Operation<'updateAnimal'>,
    { farmId, today }: OperationContext,
  ): Promise<OperationOutcome> {
    return this.database.transaction(async (tx) => {
      // The birth is checked against the mother, so neither the old nor the new one may change.
      const [before] = await readAnimals(tx, farmId, { ids: [animalId] });
      const mothers = [before?.motherId, changes.motherId].filter((id) => typeof id === 'string');
      await lockAnimals(tx, farmId, mothers);

      const records = await lockAnimalRecords(tx, farmId, animalId);
      if (!records) return rejected('RECORD_NOT_FOUND');
      const { motherId = records.animal.motherId } = changes;
      // Changed by someone else since the first read, she may not be locked yet.
      if (motherId) await lockAnimals(tx, farmId, [motherId]);
      const [mother = null] = motherId ? await readAnimals(tx, farmId, { ids: [motherId] }) : [];
      if (motherId !== null && !mother) return rejected('RECORD_NOT_FOUND');

      const updated = updateAnimal(records, changes, { mother, today });
      if (!updated.ok) return rejected(updated.error);
      return applied(await saveAnimalWithEarTag(tx, farmId, updated.value, records.animal.earTag));
    });
  }
}
