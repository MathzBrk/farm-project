---
paths:
  - '**/*.test.{ts,tsx}'
  - 'apps/api/test/**'
  - '**/vitest.config.ts'
  - 'apps/web/e2e/**'
  - 'apps/web/e2e-phone/**'
---

# Testing

Vitest is the only test runner, in every workspace and for the root scripts. Why: `docs/adr/0002-vitest.md`.

## Rules that are not negotiable

- **Never weaken, skip or delete a test to make it pass.** No `.skip`, `.only`, `.todo` on a failing test, no loosened assertion, no lowered threshold, no excluded file. Fix the code. If the test is wrong, say why and ask the developer.
- Coverage thresholds: `apps/api` and `apps/web` 80% lines; `packages/domain` 100% lines and branches, set in its `vitest.config.ts`. `pnpm test:coverage` fails below them, in CI too.

## Style

- Import explicitly: `import { describe, it, expect, vi } from 'vitest'`. There are no globals.
- Test behavior through the public surface (a use case's `execute`, a router over HTTP, a component as the user sees it), not private details.
- One behavior per `it`, named as a sentence: `it('refuses an ear tag already used on the farm')`.
- `mockReset: true` is on. Vitest resets mocks to the original implementation, not to an empty function as Jest did.

## Arrange, Act, Assert

Every test, whether unit, integration or end-to-end, has three blocks in this order, separated by a blank line: prepare, call, check. No `// Arrange` comments: the blank lines are enough. A test with nothing to prepare starts at the call.

- **One act per test**, with its result in a variable that the assert block checks. To test a second call, write a second test, unless the repetition is the behavior (sending the same operation twice): then the first call is part of the arrange.
- **Call the tested method directly, with its real name and arguments.** No helper around it, not even to fill in defaults: the reader must see what is tested and with what input. Helpers may build inputs and records (`aCow()`, `insertAnimal()`) or read the state afterwards, never call the tested method.
- For a promise that must reject, keep the promise: `const result = database.transaction(work);`, then `await expect(result).rejects.toThrow()`. Only a synchronous throw needs the call inside `expect(() => parse(input)).toThrow()`.

```ts
it('refuses a calving before the insemination', () => {
  const cow = recordsOf({ inseminations: [anInsemination({ occurredOn: '2026-01-10' })] });
  const calving = aNewCalving({ occurredOn: '2026-01-09' });

  const result = registerCalving(cow, anInsemination(), calving, aRecording);

  expect(result).toEqual({ ok: false, error: 'DATE_OUT_OF_ORDER' });
});
```

Some older tests still wrap the tested method. Do not copy them.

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
| Main actions of the web app                                      | Playwright                                                                     | `apps/web/e2e/`                                    |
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

jsdom, Testing Library and the Vite config (`mergeConfig`). Query by role and label as a user would (`getByRole('button', { name: 'Salvar' })`), which also checks accessibility. jsdom does not open images or draw, so `test/setup.ts` has stand-ins: there every file is an image. The size, the rotation and the place of a photo are checked in `e2e/photo.spec.ts`, in real browsers. Environment files are not read in tests; set values with `vi.stubEnv` (unstubbed after each test).

## Playwright tests

`apps/web/e2e/*.spec.ts` run the sample build (`--mode sample`: every screen, the herd of the design, no server) in Chromium (Android) and WebKit (iPhone) at 390 × 844: `pnpm e2e`, and its own job in CI. Import `test` and `expect` from `./test`, which fixes the date.

- **Arrange, Act, Assert**, as in every test. An Act may have several taps when together they are one action of the person.
- **No wrappers.** Call Playwright directly in the test body (`page.getByRole('button', { name: 'Salvar' }).click()`). No page objects, no helpers such as `recordPregnancy(page)`, not even for the repeated taps of the arrange block. Why: whoever reads a failing test sees exactly what the person did.
- **Start from the right animal.** The sample herd has an animal in every state, so a test does not repeat the whole cycle to get there.
- **Open an address only in Arrange**, then move by tapping: opening an address again starts the sample over.

`apps/web/e2e-demo/*.spec.ts` run the site for visitors (`--mode demo`), also with `pnpm e2e` and the same rules.

`apps/web/e2e-phone/*.spec.ts` run the app of the family with the real API and `app_test`: `pnpm e2e:phone` (needs `pnpm db:up`), and in the same job in CI. The rules above hold, except the last two.

- Each test starts with its own farm: `invitedFamily()` creates it with the access script.
- The photo files go to `photo-storage.ts`, a small storage server of the tests. The real API signs addresses for it, and no Cloudflare settings are needed.
- What opens the app without internet goes in `offline.spec.ts`. It runs only in Chromium, because Playwright does not support service workers in WebKit.
- Keep them few: one for each promise that needs two phones, the server or the service worker. The rest belongs to the tests of `src/phone/`, with `FakeApi`.

## Enforced by

Coverage thresholds in each `vitest.config.ts` (`pnpm test:coverage`, CI); the database name guard in `apps/api/test/setup/test-env.ts`; `pnpm check` runs every test. `architecture-reviewer` flags mocks used where a fake belongs, and tests that do not follow Arrange, Act, Assert or wrap the tested method.
