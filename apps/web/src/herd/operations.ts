import type { SyncOperation } from '@family-herd/contracts/sync';

type OperationType =
  | 'registerAnimal'
  | 'updateAnimal'
  | 'registerExit'
  | 'undoExit'
  | 'registerInsemination'
  | 'registerPregnancy'
  | 'registerPregnancyLoss'
  | 'registerCalving'
  | 'registerWeaning'
  | 'correctInseminationFather'
  | 'registerPhoto'
  | 'registerNote';

/** What each operation of the screens carries, as the contracts define it. */
export type OperationData = {
  readonly [T in OperationType]: Extract<SyncOperation, { type: T }>['data'];
};

/** One thing to record, or, with a type, that kind of it. */
export type HerdOperation<T extends OperationType = OperationType> = {
  readonly [K in T]: { readonly type: K; readonly data: OperationData[K] };
}[T];

/** An operation that was recorded: it has an id, and the moment, and is ready for the server. */
export type RecordedOperation = HerdOperation & {
  readonly id: string;
  readonly registeredAt: string;
};
