---
name: new-use-case
description: Add a use case to an existing API module, with a port only if it reaches an external system, a hand-written fake, a unit test and the wiring in the module and router. Developer-invoked only.
argument-hint: '[module] [UseCaseName]'
disable-model-invocation: true
allowed-tools: Read Write Edit Glob Grep
---

Add the use case `$1` to the module `$0`. Read `.claude/rules/backend-architecture.md` and `.claude/rules/testing.md` first; read `.claude/rules/database.md` too if a repository is involved.

## 1. Check the inputs

- `apps/api/src/modules/$0/$0.module.ts` must exist (otherwise the developer runs `/new-module $0` first).
- `$1` is a PascalCase verb phrase in the domain's language: `RegisterCalving`, `RecordInsemination`, not `CalvingService` or `HandleData`. The file is its kebab-case form: `register-calving.ts`.
- Ask the developer, before writing code: what the input is, what it returns, which business failures are expected, and which domain functions from `@family-herd/domain` it calls. Do not invent domain types or rules; if the domain lacks what the use case needs, stop and say so.

## 2. Port (only if the use case reaches an external system)

Reuse an existing port in `application/ports/` when it fits. Otherwise add one interface per external system, named for what it stores or does, not for the technology:

```ts
// application/ports/<thing>-repository.ts
export interface <Thing>Repository {
  findById(farmId: string, id: string): Promise<<Thing> | undefined>;
  save(farmId: string, <thing>: <Thing>): Promise<void>;
}
```

Every repository method takes `farmId` first (ARCH-11). Only the methods this use case needs (YAGNI). No interface for the use case itself, and no generic `Repository<T>` (ARCH-07).

## 3. Use case

```ts
// application/use-cases/<use-case>.ts
import type { <Thing>Repository } from '../ports/<thing>-repository';

export type <UseCase>Input = {
  farmId: string;
  registeredBy: string;
  // the fields parsed from the contract schema
};

export class <UseCase> {
  readonly #<things>: <Thing>Repository;

  constructor(<things>: <Thing>Repository) {
    this.#<things> = <things>;
  }

  async execute(input: <UseCase>Input): Promise<<Output>> {
    // load through ports with input.farmId → call domain functions → save → return
  }
}
```

Rules (ARCH-06): exactly one exported class, one public method `execute`, other exports type-only. Dependencies are stored in `readonly #private` fields (no parameter properties: `erasableSyntaxOnly`). Business decisions come from the domain package; expected failures are returned, not thrown. No `pg`, `express` or `infrastructure` imports (ARCH-03).

## 4. Test with a hand-written fake

```ts
// application/use-cases/<use-case>.test.ts
import { describe, expect, it } from 'vitest';

import type { <Thing>Repository } from '../ports/<thing>-repository';
import { <UseCase> } from './<use-case>';

class Fake<Thing>Repository implements <Thing>Repository {
  readonly saved: Array<{ farmId: string; <thing>: <Thing> }> = [];
  // implement each port method over the array, filtering by farmId like the real adapter
}

describe('<UseCase>', () => {
  it('<does the expected thing, as a sentence>', async () => {
    const <things> = new Fake<Thing>Repository();
    const useCase = new <UseCase>(<things>);
    // act, then assert on the result and on the fake's state
  });
});
```

Cover the happy path, every expected failure, and that another farm's data is never read or written. No `vi.mock` for ports. If a second test file needs the same fake, move it to `application/ports/<thing>-repository.fake.ts`.

## 5. Adapter (only if the port is new)

`infrastructure/pg-<thing>-repository.ts`: `export class Pg<Thing>Repository implements <Thing>Repository`, receiving `Database` from `platform/database.ts` in its constructor; parameterized SQL that filters or writes `farm_id`; maps rows to domain types. Test it in `apps/api/test/$0-<thing>-repository.integration.test.ts` against `app_test`. If the table does not exist yet, stop: the developer writes it with `/new-migration`.

## 6. Wire it

- `$0.module.ts`: add the dependencies the module now needs (for example `{ database }: { database: Database }`), build the adapter, then the use case, and pass the use case to the router. Update the call in `apps/api/src/routes.ts` (and `createApiRouter`'s parameters if it lacks the dependency).
- `http/$0.router.ts`: accept the use case, add the route: parse with the schema from `@family-herd/contracts` (via `parse` from `platform/errors.ts`), take `farmId` and `registeredBy` from the authenticated request (access arrives in M2; until then ask the developer), call `execute`, map the result to the wire format. Add the schema to `packages/contracts` first if it does not exist (see `.claude/rules/contracts.md`). Cover the route in an integration test.

## 7. Verify

Run the quick gate (`pnpm lint && pnpm typecheck && pnpm exec turbo run test:unit && pnpm test:root`), then `pnpm check` with `pnpm db:up` if an adapter or route changed.
