import { fail, ok, type Result } from '../result';
import type { HerdErrorCode } from './errors';
import { hasBreedingEvents } from './history';
import type { AnimalRecords, Calving, Insemination, Pregnancy } from './records';

/** The record to undo, with the records that may depend on it. */
export type UndoTarget =
  | {
      readonly recordType: 'insemination';
      readonly record: Insemination;
      readonly cow: AnimalRecords;
    }
  | { readonly recordType: 'pregnancy'; readonly record: Pregnancy; readonly cow: AnimalRecords }
  | {
      readonly recordType: 'calving';
      readonly record: Calving;
      readonly calves: readonly AnimalRecords[];
    }
  | { readonly recordType: 'animal'; readonly record: AnimalRecords }
  | {
      readonly recordType: 'pregnancyLoss' | 'weaning' | 'photo' | 'note';
      readonly record: { readonly id: string };
    };

export type UndoneRecord = {
  readonly recordType: UndoTarget['recordType'];
  readonly recordId: string;
};

/**
 * Every record to undo together, or an error when others still depend on it. Mistakes are
 * undone from the last to the first; only a calving takes others along: the calves it added.
 */
export function undoRecord(target: UndoTarget): Result<readonly UndoneRecord[], HerdErrorCode> {
  if (hasLinkedRecords(target)) return fail('HAS_LINKED_RECORDS');
  switch (target.recordType) {
    case 'animal':
      return ok([undoneAnimal(target.record)]);
    case 'calving':
      return ok([
        { recordType: 'calving', recordId: target.record.id },
        ...target.calves.map(undoneAnimal),
      ]);
    default:
      return ok([{ recordType: target.recordType, recordId: target.record.id }]);
  }
}

const undoneAnimal = ({ animal }: AnimalRecords): UndoneRecord => ({
  recordType: 'animal',
  recordId: animal.id,
});

function hasLinkedRecords(target: UndoTarget): boolean {
  switch (target.recordType) {
    case 'insemination':
      return [...target.cow.pregnancies, ...target.cow.calvings].some(
        ({ inseminationId }) => inseminationId === target.record.id,
      );
    case 'pregnancy':
      return pregnancyHasEnded(target.record, target.cow);
    case 'calving':
      return target.calves.some(hasOwnRecords);
    case 'animal':
      return hasOwnRecords(target.record);
    default:
      return false;
  }
}

const pregnancyHasEnded = (pregnancy: Pregnancy, cow: AnimalRecords) =>
  cow.pregnancyLosses.some(({ pregnancyId }) => pregnancyId === pregnancy.id) ||
  cow.calvings.some(({ inseminationId }) => inseminationId === pregnancy.inseminationId);

const hasOwnRecords = (records: AnimalRecords) =>
  hasBreedingEvents(records) ||
  records.animal.exit !== null ||
  records.weaning !== null ||
  [records.offspring, records.photos, records.notes].some((linked) => linked.length > 0);
