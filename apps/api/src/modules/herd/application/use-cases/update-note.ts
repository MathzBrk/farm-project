import { updateNote } from '@family-herd/domain/herd';

import type { Database } from '../../../../platform/database';
import type { OperationContext, OperationOutcome } from '../../herd.module';
import { applied, type Operation, rejected } from '../operation';
import { findRecord } from '../queries/find-record';
import { lockAnimals } from '../queries/lock-animals';
import { readNotes } from '../queries/read-records';

export class UpdateNote {
  private readonly database: Database;

  constructor(database: Database) {
    this.database = database;
  }

  async execute(
    { data }: Operation<'updateNote'>,
    { farmId, today }: OperationContext,
  ): Promise<OperationOutcome> {
    return this.database.transaction(async (tx) => {
      const found = await findRecord(tx, farmId, 'note', data.noteId);
      if (!found) return rejected('RECORD_NOT_FOUND');
      await lockAnimals(tx, farmId, [found.animalId]);
      const [note] = await readNotes(tx, farmId, { ids: [data.noteId] });
      if (!note) return rejected('RECORD_NOT_FOUND');

      const updated = updateNote(note, data, today);
      if (!updated.ok) return rejected(updated.error);
      await tx.query('UPDATE notes SET body = $3, noted_on = $4 WHERE farm_id = $1 AND id = $2', [
        farmId,
        data.noteId,
        updated.value.body,
        updated.value.notedOn,
      ]);
      return applied();
    });
  }
}
