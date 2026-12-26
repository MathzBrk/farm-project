import { registerNote } from '@family-herd/domain/herd';

import type { Database } from '../../../../platform/database';
import type { OperationContext, OperationOutcome } from '../../herd.module';
import { applied, type Operation, recordingOf, rejected } from '../operation';
import { findRecord } from '../queries/find-record';
import { lockAnimalRecords } from '../queries/lock-animal-records';

export class RegisterNote {
  private readonly database: Database;

  constructor(database: Database) {
    this.database = database;
  }

  async execute(
    operation: Operation<'registerNote'>,
    context: OperationContext,
  ): Promise<OperationOutcome> {
    const { data } = operation;
    const { farmId } = context;
    return this.database.transaction(async (tx) => {
      const records = await lockAnimalRecords(tx, farmId, data.animalId);
      if (await findRecord(tx, farmId, 'note', data.noteId)) return applied();

      if (!records) return rejected('RECORD_NOT_FOUND');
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
      const saved = rowCount === 1 || (await findRecord(tx, farmId, 'note', data.noteId));
      return saved ? applied() : rejected('INVALID_OPERATION');
    });
  }
}
