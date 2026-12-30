import { randomUUID } from 'node:crypto';

import type { SyncOperation } from '@family-herd/contracts/sync';

import type { HerdModule, OperationOutcome } from '../herd/herd.module';

type Operations = HerdModule['operations'];
type Context = Parameters<Operations['registerAnimal']>[1];
type Received = {
  handler: SyncOperation['type'];
  operation: SyncOperation;
  context: Context;
};

export const APPLIED: OperationOutcome = { status: 'applied', warnings: [] };

/** Stands in for the herd module: remembers what it received and answers `answer`. */
export class FakeHerd {
  readonly received: Received[] = [];
  readonly operations: Operations;
  private readonly answer: (operation: SyncOperation) => OperationOutcome;

  constructor(answer: (operation: SyncOperation) => OperationOutcome = () => APPLIED) {
    this.answer = answer;
    this.operations = {
      registerAnimal: this.handlerOf('registerAnimal'),
      updateAnimal: this.handlerOf('updateAnimal'),
      registerExit: this.handlerOf('registerExit'),
      undoExit: this.handlerOf('undoExit'),
      registerInsemination: this.handlerOf('registerInsemination'),
      registerPregnancy: this.handlerOf('registerPregnancy'),
      registerPregnancyLoss: this.handlerOf('registerPregnancyLoss'),
      registerCalving: this.handlerOf('registerCalving'),
      registerWeaning: this.handlerOf('registerWeaning'),
      correctEventDate: this.handlerOf('correctEventDate'),
      correctInseminationFather: this.handlerOf('correctInseminationFather'),
      registerPhoto: this.handlerOf('registerPhoto'),
      setCoverPhoto: this.handlerOf('setCoverPhoto'),
      registerNote: this.handlerOf('registerNote'),
      updateNote: this.handlerOf('updateNote'),
      voidRecord: this.handlerOf('voidRecord'),
      renameFarm: this.handlerOf('renameFarm'),
    };
  }

  private handlerOf(handler: SyncOperation['type']) {
    return async (operation: SyncOperation, context: Context): Promise<OperationOutcome> => {
      // Let another operation overtake this one if the push did not wait for it.
      await new Promise((resolve) => setImmediate(resolve));
      const outcome = this.answer(operation);
      this.received.push({ handler, operation, context });
      return outcome;
    };
  }
}

const registration = () => ({ id: randomUUID(), registeredAt: '2026-12-01T12:00:00.000Z' });

/** A valid operation with some text in it. */
export const aNote = (body = 'Vacinada') => ({
  ...registration(),
  type: 'registerNote' as const,
  data: { noteId: randomUUID(), animalId: randomUUID(), body, notedOn: '2026-12-01' },
});

export const anUndoneExit = () => ({
  ...registration(),
  type: 'undoExit' as const,
  data: { animalId: randomUUID() },
});
