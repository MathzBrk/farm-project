import { undoRecord, type UndoTarget } from '@family-herd/domain/herd';

import type { Database, DatabaseAccess } from '../../../../platform/database';
import type { OperationContext, OperationOutcome } from '../../herd.module';
import { applied, type Operation, processOnce, rejected } from '../operation';
import { findRecord } from '../queries/find-record';
import { lockAnimalRecords } from '../queries/lock-animal-records';
import { lockAnimals } from '../queries/lock-animals';
import { lockEvent } from '../queries/lock-event';

const VOID = {
  animal: 'UPDATE animals SET voided_at = $3, voided_by = $4 WHERE farm_id = $1 AND id = $2',
  photo: 'UPDATE animal_photos SET voided_at = $3, voided_by = $4 WHERE farm_id = $1 AND id = $2',
  insemination:
    'UPDATE inseminations SET voided_at = $3, voided_by = $4 WHERE farm_id = $1 AND id = $2',
  pregnancy: 'UPDATE pregnancies SET voided_at = $3, voided_by = $4 WHERE farm_id = $1 AND id = $2',
  pregnancyLoss:
    'UPDATE pregnancy_losses SET voided_at = $3, voided_by = $4 WHERE farm_id = $1 AND id = $2',
  calving: 'UPDATE calvings SET voided_at = $3, voided_by = $4 WHERE farm_id = $1 AND id = $2',
  weaning: 'UPDATE weanings SET voided_at = $3, voided_by = $4 WHERE farm_id = $1 AND id = $2',
  note: 'UPDATE notes SET voided_at = $3, voided_by = $4 WHERE farm_id = $1 AND id = $2',
} as const;

export class VoidRecord {
  private readonly database: DatabaseAccess;

  constructor(database: DatabaseAccess) {
    this.database = database;
  }

  async execute(
    { id, data, registeredAt }: Operation<'voidRecord'>,
    { farmId, userId }: OperationContext,
  ): Promise<OperationOutcome> {
    return this.database.transaction((tx) =>
      processOnce(tx, farmId, id, async () => {
        const found = await findRecord(tx, farmId, data.recordType, data.recordId);
        if (!found) return rejected('RECORD_NOT_FOUND');
        const target = await lockTarget(tx, farmId, data, found.animalId);
        // It exists, so it was already undone: who did it first stays.
        if (!target) return applied();

        const undone = undoRecord(target);
        if (!undone.ok) return rejected(undone.error);
        for (const { recordType, recordId } of undone.value) {
          await tx.query(VOID[recordType], [farmId, recordId, registeredAt, userId]);
        }
        return applied();
      }),
    );
  }
}

/** The record with what may depend on it, or null when it was undone. */
async function lockTarget(
  tx: Pick<Database, 'query'>,
  farmId: string,
  { recordType, recordId }: Operation<'voidRecord'>['data'],
  animalId: string,
): Promise<UndoTarget | null> {
  switch (recordType) {
    case 'animal': {
      const record = await lockAnimalRecords(tx, farmId, recordId);
      return record && { recordType, record };
    }
    case 'photo':
    case 'note': {
      await lockAnimals(tx, farmId, [animalId]);
      const found = await findRecord(tx, farmId, recordType, recordId);
      return found && !found.voided ? { recordType, record: { id: recordId } } : null;
    }
    default:
      return lockEvent(tx, farmId, recordType, recordId);
  }
}
