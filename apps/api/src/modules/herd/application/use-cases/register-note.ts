import { registerNote } from '@family-herd/domain/herd';

import type { DatabaseAccess } from '../../../../platform/database';
import type { OperationContext, OperationOutcome } from '../../herd.module';
import { applied, type Operation, processOnce, recordingOf, rejected } from '../operation';
import { findRecord, unsavedOutcome } from '../queries/find-record';
import { lockAnimal } from '../queries/lock-animal';

export class RegisterNote {
  private readonly database: DatabaseAccess;

  constructor(database: DatabaseAccess) {
    this.database = database;
  }

  async execute(
    operation: Operation<'registerNote'>,
    context: OperationContext,
  ): Promise<OperationOutcome> {
    const { data } = operation;
    const { farmId } = context;
    return this.database.transaction((tx) =>
      processOnce(tx, farmId, operation.id, async () => {
        const animal = await lockAnimal(tx, farmId, data.animalId);
        if (await findRecord(tx, farmId, 'note', data.noteId)) return applied();

        if (!animal) return rejected('RECORD_NOT_FOUND');
        const note = registerNote(data, recordingOf(operation, context));
        if (!note.ok) return rejected(note.error);

        const { rowCount } = await tx.query(
          `INSERT INTO notes (farm_id, id, animal_id, body, noted_on, registered_by, registered_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           ON CONFLICT (id) DO NOTHING`,
          [
            farmId,
            note.value.id,
            note.value.animalId,
            note.value.body,
            note.value.notedOn,
            note.value.registeredBy,
            note.value.registeredAt,
          ],
        );
        return rowCount === 1 ? applied() : unsavedOutcome(tx, farmId, 'note', data.noteId);
      }),
    );
  }
}
