import { registerPhoto } from '@family-herd/domain/herd';

import type { Database } from '../../../../platform/database';
import type { OperationContext, OperationOutcome } from '../../herd.module';
import { applied, type Operation, recordingOf, rejected } from '../operation';
import { findRecord } from '../queries/find-record';
import { lockAnimalRecords } from '../queries/lock-animal-records';

export class RegisterPhoto {
  private readonly database: Database;

  constructor(database: Database) {
    this.database = database;
  }

  async execute(
    operation: Operation<'registerPhoto'>,
    context: OperationContext,
  ): Promise<OperationOutcome> {
    const { data } = operation;
    const { farmId } = context;
    return this.database.transaction(async (tx) => {
      const records = await lockAnimalRecords(tx, farmId, data.animalId);
      if (await findRecord(tx, farmId, 'photo', data.photoId)) return applied();

      if (!records) return rejected('RECORD_NOT_FOUND');
      const photo = registerPhoto(data, recordingOf(operation, context));
      if (!photo.ok) return rejected(photo.error);

      // The file comes later, straight from the phone to the storage, under this key.
      const { rowCount } = await tx.query(
        `INSERT INTO animal_photos (farm_id, id, animal_id, storage_key, taken_on, registered_by,
           registered_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (id) DO NOTHING`,
        [
          farmId,
          photo.value.id,
          photo.value.animalId,
          `${farmId}/${photo.value.id}`,
          photo.value.takenOn,
          photo.value.registeredBy,
          photo.value.registeredAt,
        ],
      );
      const saved = rowCount === 1 || (await findRecord(tx, farmId, 'photo', data.photoId));
      return saved ? applied() : rejected('INVALID_OPERATION');
    });
  }
}
