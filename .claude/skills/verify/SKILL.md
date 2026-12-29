---
name: verify
description: Run the repository gates (quick gate, then pnpm check) and explain each failure, mapping [ARCH-xx] errors to the rule file that explains them. Use before reporting any code change as done, or when a gate or CI fails.
allowed-tools: Read Grep Glob Bash(pnpm lint *) Bash(pnpm typecheck *) Bash(pnpm test *) Bash(pnpm test:root *) Bash(pnpm test:coverage *) Bash(pnpm check *) Bash(pnpm check:migrations *) Bash(pnpm format *) Bash(pnpm smoke *) Bash(pnpm db:up *) Bash(pnpm exec turbo run *)
---

Run the gates in order and stop at the first failing step. Do not change code inside this skill unless the user asked you to fix failures; report first.

## 1. Quick gate (no database)

```sh
pnpm lint && pnpm typecheck && pnpm exec turbo run test:unit && pnpm test:root
```

## 2. Full gate

If the quick gate passes, run the definition of done. It needs the local database (`pnpm db:up`; if it is not running, start it, and if port 5442 is taken see "Local database" in `README.md`):

```sh
pnpm check
```

`pnpm check` = format check, lint, typecheck, all tests (including integration tests on `app_test`), build, knip, `pnpm arch`, `pnpm dup`.

If the change touched `apps/api/migrations`, also run `pnpm check:migrations`. CI additionally runs coverage, migrations on an empty database, the smoke test, commit lint and audit; run `pnpm test:coverage` or `pnpm smoke` locally when the change could affect them.

## 3. Explain failures

For each failure, report: the command, the file and line, the message, the cause, and the fix you propose.

Map rule ids to the file that explains them (the message also names it after `See`):

| Id                  | Topic                                                      | Read                                                              |
| ------------------- | ---------------------------------------------------------- | ----------------------------------------------------------------- |
| ARCH-01, ARCH-02    | domain imports and purity                                  | `.claude/rules/domain.md`                                         |
| ARCH-03, 04, 06, 07 | API layers, module isolation, use case shape, abstractions | `.claude/rules/backend-architecture.md`                           |
| ARCH-05             | app isolation                                              | `.claude/rules/backend-architecture.md`, `.claude/rules/web.md`   |
| ARCH-08             | file and function size, complexity                         | `.claude/rules/backend-architecture.md` (split by responsibility) |
| ARCH-09             | unused file, export, dependency or catalog entry (knip)    | remove it, or wire it where it is meant to be used                |
| ARCH-10             | duplicated block (jscpd)                                   | extract a plain function in the owning layer; no base classes     |
| ARCH-11             | SQL without `farm_id`                                      | `.claude/rules/database.md`                                       |
| ARCH-12             | migration on `main` changed, or out of order               | `.claude/rules/database.md`                                       |
| ARCH-13, ARCH-14    | fixture tests of the rules                                 | `.claude/rules/quality-gates.md`                                  |
| ARCH-15             | run-time value inside SQL text                             | `.claude/rules/database.md`                                       |

Other common failures:

- `prettier --check`: run `pnpm format`.
- Coverage below threshold: add tests for the uncovered behavior (`.claude/rules/testing.md`).
- Integration tests refusing the database: the URL must end in `/app_test`; check `pnpm db:up` and `TEST_DATABASE_URL`.
- Commit lint (CI): Conventional Commits with an allowed scope and no `Co-Authored-By` trailer.

## Never

- Never weaken, skip or delete a test, lower a threshold, add `eslint-disable`, or widen an ignore list to make a gate pass.
- Never report success while a gate is red. If something cannot be run (no Docker, no network), say exactly which step was skipped.
