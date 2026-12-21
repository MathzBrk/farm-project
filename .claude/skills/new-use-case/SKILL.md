---
name: new-use-case
description: Add a use case to an existing API module, with its SQL, a test, a port only for external systems other than the database, and the wiring in the module and router. Developer-invoked only.
argument-hint: '[module] [UseCaseName]'
disable-model-invocation: true
allowed-tools: Read Write Edit Glob Grep
---

Add the use case `$1` to the module `$0`. Read `.claude/rules/backend-architecture.md` and `.claude/rules/testing.md` first; read `.claude/rules/database.md` too if it uses the database.

## 1. Check the inputs

- `apps/api/src/modules/$0/$0.module.ts` must exist (otherwise the developer runs `/new-module $0` first).
- `$1` is a PascalCase verb phrase in the domain's language: `RegisterCalving`, `RecordInsemination`, not `CalvingService` or `HandleData`. The file is its kebab-case form: `register-calving.ts`.
- Ask the developer, before writing code: what the input is, what it returns, which business failures are expected, and which domain functions from `@family-herd/domain` it calls. Do not invent domain types or rules; if the domain lacks what the use case needs, stop and say so.

## 2. Use case

```ts
// application/use-cases/<use-case>.ts
import type { Database } from '../../../../platform/database';

export type <UseCase>Input = {
  farmId: string;
  registeredBy: string;
  // the fields parsed from the contract schema
};

export class <UseCase> {
  private readonly database: Database;

  constructor(database: Database) {
    this.database = database;
  }

  async execute(input: <UseCase>Input): Promise<<Output>> {
    // query with input.farmId → call domain functions → write → return
  }
}
```

Rules:

- Exactly one exported class, one public method `execute`, other exports type-only (ARCH-06). Private members use the `private` keyword, never `#names`; no parameter properties (`erasableSyntaxOnly`).
- The SQL lives in the use case: `this.database.query<Row>('SELECT … WHERE farm_id = $1 AND id = $2', [input.farmId, input.id])`. Always parameterized, always with `farm_id` (ARCH-11). Map rows to domain types right there. No repositories (ARCH-07).
- If another use case already runs the same query, extract it to `application/queries/<name>.ts` as a plain function that takes `database` and `farmId`, and use it in both.
- If two writes must succeed together and `Database` has no `transaction()` yet, stop and tell the developer: it is added as described in `docs/adr/0010-sql-in-use-cases-without-repositories.md`.
- If the table does not exist yet, stop: the developer writes it with `/new-migration`.
- Business decisions come from the domain package; expected failures are returned, not thrown. No `pg`, `express` or `infrastructure` imports (ARCH-03).

## 3. Port and adapter (only for an external system other than the database)

Photo storage or e-mail, for example. Reuse a port in `application/ports/` when one fits. Otherwise add one `interface` with only the methods this use case needs, named for what it does (`PhotoStorage`, not `S3Client`), and a class in `infrastructure/` that implements it. The use case receives the port in its constructor, next to `database`. No interface for the use case itself.

## 4. Test

If the use case uses the database, write `apps/api/test/$0-<use-case>.integration.test.ts` against `app_test`, starting each test from a clean state with the helpers in `test/helpers/db.ts`. If it does not, write a unit test next to it. Never mock or fake `Database`; replace other ports with a hand-written fake class in the test file (`<port>.fake.ts` next to the port once a second test needs it).

Cover the happy path, every expected failure, and that another farm's data is never read or changed.

## 5. Wire it

- `$0.module.ts`: add the dependencies the module now needs (for example `{ database }: { database: Database }`), build the use case and pass it to the router. Update the call in `apps/api/src/routes.ts` (and `createApiRouter`'s parameters if it lacks the dependency).
- `http/$0.router.ts`: accept the use case, add the route: parse with the schema from `@family-herd/contracts` (via `parse` from `platform/errors.ts`), take `farmId` and `registeredBy` from the authenticated request (access arrives in M2; until then ask the developer), call `execute`, map the result to the wire format. Add the schema to `packages/contracts` first if it does not exist (see `.claude/rules/contracts.md`). Cover the route in an integration test.

## 6. Verify

Run the quick gate (`pnpm lint && pnpm typecheck && pnpm exec turbo run test:unit && pnpm test:root`), then `pnpm check` with `pnpm db:up` if the use case uses the database or a route changed.
