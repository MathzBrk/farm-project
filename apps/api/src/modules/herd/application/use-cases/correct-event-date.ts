import { correctEventDate } from '@family-herd/domain/herd';

import type { DatabaseAccess } from '../../../../platform/database';
import type { OperationContext, OperationOutcome } from '../../herd.module';
import { applied, type Operation, processOnce, rejected } from '../operation';
import { lockEvent } from '../queries/lock-event';
import { saveAnimal } from '../queries/save-animal';

const SAVE_DATE = {
  insemination: 'UPDATE inseminations SET occurred_on = $3 WHERE farm_id = $1 AND id = $2',
  pregnancy: 'UPDATE pregnancies SET confirmed_on = $3 WHERE farm_id = $1 AND id = $2',
  pregnancyLoss: 'UPDATE pregnancy_losses SET occurred_on = $3 WHERE farm_id = $1 AND id = $2',
  calving: 'UPDATE calvings SET occurred_on = $3 WHERE farm_id = $1 AND id = $2',
  weaning: 'UPDATE weanings SET occurred_on = $3 WHERE farm_id = $1 AND id = $2',
} as const;

export class CorrectEventDate {
  private readonly database: DatabaseAccess;

  constructor(database: DatabaseAccess) {
    this.database = database;
  }

  async execute(
    { id, data: { recordType, recordId, date } }: Operation<'correctEventDate'>,
    { farmId, today }: OperationContext,
  ): Promise<OperationOutcome> {
    return this.database.transaction((tx) =>
      processOnce(tx, farmId, id, async () => {
        const event = await lockEvent(tx, farmId, recordType, recordId);
        if (!event) return rejected('RECORD_NOT_FOUND');

        const corrected = correctEventDate(event, date, today);
        if (!corrected.ok) return rejected(corrected.error);
        await tx.query(SAVE_DATE[recordType], [farmId, recordId, date]);
        const calves = corrected.value.recordType === 'calving' ? corrected.value.calves : [];
        for (const calf of calves) await saveAnimal(tx, farmId, calf);
        return applied();
      }),
    );
  }
}
