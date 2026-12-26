import type { PullResponse, PushResponse, SyncOperation } from '@family-herd/contracts/sync';
import { expectTypeOf, it } from 'vitest';

import type { AccessModule } from './access/access.module';
import type { HerdModule, OperationOutcome } from './herd/herd.module';

// The modules are built at the same time, against these types. A mismatch with the contracts
// fails typecheck here, not when the modules meet.

type Read<T extends (farmId: string) => Promise<unknown>> = Awaited<ReturnType<T>>;

it('covers the whole pull with what access and herd read', () => {
  type Pulled = Read<AccessModule['readFarm']> & Read<HerdModule['readHerd']>;

  expectTypeOf<Pulled>().toExtend<PullResponse>();
});

it('handles every operation the phone can send', () => {
  type Handled = keyof HerdModule['operations'];

  expectTypeOf<Handled>().toEqualTypeOf<SyncOperation['type']>();
});

it('answers an operation with what the push sends back', () => {
  type Answered = OperationOutcome & { operationId: string };

  expectTypeOf<Answered>().toExtend<PushResponse['results'][number]>();
});
