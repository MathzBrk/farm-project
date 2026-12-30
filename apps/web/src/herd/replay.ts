import type { PullResponse } from '@family-herd/contracts/sync';

import { localDateOf } from './dates';
import type { HerdOperation, OperationData, RecordedOperation } from './operations';
import { recordAll } from './recorder';

/**
 * The farm with the records of this phone on top. It leaves out a record that the farm already
 * has, and one that is no longer possible because someone else changed the animal: the server
 * decides about it, and a notice explains.
 */
export function replay(
  herd: PullResponse,
  operations: readonly RecordedOperation[],
  registeredBy: string,
): PullResponse {
  return operations.reduce((current, operation) => {
    if (isAlreadyIn(current, operation)) return current;
    const { registeredAt } = operation;
    // The day of the record, so a clock that goes back does not hide it as "in the future".
    const today = localDateOf(new Date(registeredAt));
    const outcome = recordAll(current, [operation], { today, registeredBy, registeredAt });
    return outcome.ok ? outcome.value : current;
  }, herd);
}

type AlreadyIn = {
  readonly [T in keyof OperationData]: (herd: PullResponse, data: OperationData[T]) => boolean;
};

const isAlreadyIn = <T extends keyof OperationData>(
  herd: PullResponse,
  { type, data }: HerdOperation<T>,
): boolean => ALREADY_IN[type](herd, data);

const hasId = (records: readonly { readonly id: string }[], id: string) =>
  records.some((record) => record.id === id);

/** These change a record that exists: doing them twice gives the same herd. */
const canRepeat = () => false;

const ALREADY_IN: AlreadyIn = {
  registerAnimal: ({ animals }, { animalId }) => hasId(animals, animalId),
  registerInsemination: ({ inseminations }, data) => hasId(inseminations, data.inseminationId),
  registerPregnancy: ({ pregnancies }, { pregnancyId }) => hasId(pregnancies, pregnancyId),
  registerPregnancyLoss: ({ pregnancyLosses }, data) =>
    hasId(pregnancyLosses, data.pregnancyLossId),
  registerCalving: ({ calvings }, { calvingId }) => hasId(calvings, calvingId),
  registerWeaning: ({ weanings }, { weaningId }) => hasId(weanings, weaningId),
  registerPhoto: ({ photos }, { photoId }) => hasId(photos, photoId),
  registerNote: ({ notes }, { noteId }) => hasId(notes, noteId),
  updateAnimal: canRepeat,
  registerExit: canRepeat,
  undoExit: canRepeat,
  correctInseminationFather: canRepeat,
  setCoverPhoto: canRepeat,
  voidRecord: canRepeat,
  renameFarm: canRepeat,
};
