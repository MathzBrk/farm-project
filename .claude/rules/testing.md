---
paths:
  - '**/*.test.{ts,tsx}'
  - 'apps/api/test/**'
  - '**/vitest.config.ts'
---

# Testing

Vitest is the only test runner, in every workspace and for the root scripts. Why: `docs/adr/0002-vitest.md`.

## Rules that are not negotiable

- **Never weaken, skip or delete a test to make it pass.** No `.skip`, `.only`, `.todo` on a failing test, no loosened assertion, no lowered threshold, no excluded file. Fix the code. If the test is wrong, say why and ask the developer.
- Coverage thresholds: `apps/api` and `apps/web` 80% lines; `packages/domain` 100% lines and branches, configured when M1 creates the package (its `vitest.config.ts` and `test:coverage` script). `pnpm test:coverage` fails below them, in CI too.

## Style

- Import explicitly: `import { describe, it, expect, vi } from 'vitest'`. There are no globals.
- Test behavior through the public surface (a use case's `execute`, a router over HTTP, a component as the user sees it), not private details.
- One behavior per `it`, named as a sentence: `it('refuses an ear tag already used on the farm')`.
- `mockReset: true` is on. Vitest resets mocks to the original implementation, not to an empty function as Jest did.

## What each layer needs

| Code                                                             | Test                                                                           | Where                                              |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------ | -------------------------------------------------- |
| Domain functions                                                 | unit, plain values in and out, no mocks                                        | next to the code in `packages/domain/src`          |
| Use cases that use the database                                  | integration against the real PostgreSQL `app_test`, with fakes for other ports | `apps/api/test/<m>-<use-case>.integration.test.ts` |
| Use cases that do not                                            | unit, with hand-written fakes of their ports                                   | next to the use case, `<name>.test.ts`             |
| Adapters (`infrastructure/`), `platform/database.ts`, app wiring | integration                                                                    | `apps/api/test/*.integration.test.ts`              |
| Routers                                                          | integration over HTTP with `supertest`                                         | `apps/api/test/`                                   |
| Platform pure code (env, errors, logger)                         | unit                                                                           | `apps/api/src/platform/`                           |
| Web components                                                   | unit with jsdom and Testing Library                                            | next to the component                              |
| Root scripts, hooks, ESLint rules                                | unit (rules with inline fixtures)                                              | next to the code                                   |

## Fakes, not mocks

The database is never faked: use cases run against `app_test`, and their tests check that another farm's data is not read or changed. Other external systems (photo storage, e-mail) are replaced by **hand-written fakes** of their ports: a small class in the test file that implements the port interface with an in-memory array or map. Do not use `vi.mock` or `vi.fn()` stand-ins for ports.

Why: a fake is type-checked against the port, so when the port changes the compiler points at every test; a module mock silently keeps the old shape and couples the test to file paths.

If two test files need the same fake, move it to `<port-name>.fake.ts` next to the port. `vi.fn()` is fine for callbacks and loggers; `vi.mock` is reserved for third-party modules with no port in front of them.

## Integration tests

- Run serially (`fileParallelism: false`) because they share one database.
- Only against `app_test`. `test/setup/test-env.ts` refuses any other database name; `TEST_DATABASE_URL` overrides the URL in `.env.test`.
- Migrations are applied in the global setup; each test starts from a clean state using the helpers in `test/helpers/db.ts` (which keep the `pgmigrations` table).
- Need `pnpm db:up`. The quick gate runs only unit tests and needs no database.

## Web tests

jsdom, Testing Library and the Vite config (`mergeConfig`). Query by role and label as a user would (`getByRole('button', { name: 'Salvar' })`), which also checks accessibility. Environment files are not read in tests; set values with `vi.stubEnv` (unstubbed after each test).

## Enforced by

Coverage thresholds in each `vitest.config.ts` (`pnpm test:coverage`, CI); the database name guard in `apps/api/test/setup/test-env.ts`; `pnpm check` runs every test. `architecture-reviewer` flags mocks used where a fake belongs.
