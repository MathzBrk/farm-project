import { setCoverPhoto } from '@family-herd/domain/herd';

import type { DatabaseAccess } from '../../../../platform/database';
import type { OperationContext, OperationOutcome } from '../../herd.module';
import { applied, type Operation, processOnce, rejected } from '../operation';
import { lockAnimalRecords } from '../queries/lock-animal-records';
import { saveAnimal } from '../queries/save-animal';

export class SetCoverPhoto {
  private readonly database: DatabaseAccess;

  constructor(database: DatabaseAccess) {
    this.database = database;
  }

  async execute(
    { id, data: { animalId, photoId } }: Operation<'setCoverPhoto'>,
    { farmId }: OperationContext,
  ): Promise<OperationOutcome> {
    return this.database.transaction((tx) =>
      processOnce(tx, farmId, id, async () => {
        const records = await lockAnimalRecords(tx, farmId, animalId);
        if (!records) return rejected('RECORD_NOT_FOUND');

        const animal = setCoverPhoto(records, photoId);
        if (!animal.ok) return rejected(animal.error);
        await saveAnimal(tx, farmId, animal.value);
        return applied();
      }),
    );
  }
}
