import { registerPhoto } from '@family-herd/domain/herd';

import type { DatabaseAccess } from '../../../../platform/database';
import type { OperationContext, OperationOutcome } from '../../herd.module';
import { applied, type Operation, processOnce, recordingOf, rejected } from '../operation';
import { findRecord, unsavedOutcome } from '../queries/find-record';
import { lockAnimal } from '../queries/lock-animal';

export class RegisterPhoto {
  private readonly database: DatabaseAccess;

  constructor(database: DatabaseAccess) {
    this.database = database;
  }

  async execute(
    operation: Operation<'registerPhoto'>,
    context: OperationContext,
  ): Promise<OperationOutcome> {
    const { data } = operation;
    const { farmId } = context;
    return this.database.transaction((tx) =>
      processOnce(tx, farmId, operation.id, async () => {
        const animal = await lockAnimal(tx, farmId, data.animalId);
        if (await findRecord(tx, farmId, 'photo', data.photoId)) return applied();

        if (!animal) return rejected('RECORD_NOT_FOUND');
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
        return rowCount === 1 ? applied() : unsavedOutcome(tx, farmId, 'photo', data.photoId);
      }),
    );
  }
}
