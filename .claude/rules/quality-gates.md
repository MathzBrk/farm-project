---
paths:
  - 'packages/eslint-config/**'
  - 'scripts/**'
  - '.github/**'
  - '.claude/hooks/**'
---

# Quality gates and fitness functions

Rules for agents are guidance; gates are enforcement. Every architecture rule is a deterministic check that runs the same way in the editor, in the Claude Code hooks, in `pnpm check` and in CI. Why: `docs/adr/0003-agent-instructions.md`, `docs/adr/0004-functional-domain-oop-use-cases-and-adapters.md`.

## Where the checks live

| Check                                                     | Mechanism                                                       | Location                                                          |
| --------------------------------------------------------- | --------------------------------------------------------------- | ----------------------------------------------------------------- |
| ARCH-01, 02 domain imports and purity                     | ESLint builder `domainConfig()`                                 | `packages/eslint-config/architecture.js`, root `eslint.config.js` |
| ARCH-03, 04, 05, 07 layering, modules, apps, abstractions | ESLint builders `apiConfig()`, `webConfig()`                    | `architecture.js`, `apps/*/eslint.config.ts`                      |
| ARCH-06 use case shape                                    | custom rule `family-herd/use-case-shape`                        | `architecture.js`                                                 |
| ARCH-08 size and complexity                               | core and `@typescript-eslint` rules, re-exported by `plugin.js` | `packages/eslint-config/base.js`                                  |
| ARCH-09 unused code                                       | knip                                                            | `knip.json`, `pnpm knip`                                          |
| ARCH-10 duplication                                       | jscpd                                                           | `.jscpd.json`, `pnpm dup`                                         |
| ARCH-11 farm scope                                        | custom rule `family-herd/sql-farm-scope`                        | `architecture.js`                                                 |
| ARCH-12 migration immutability                            | script                                                          | `scripts/check-migrations.ts`, `pnpm check:migrations` (CI)       |
| ARCH-13 fixtures                                          | Vitest                                                          | `packages/eslint-config/test/*.test.ts`                           |
| ARCH-15 SQL parameters                                    | custom rule `family-herd/sql-parameters`                        | `architecture.js`                                                 |
| Layout, package dependencies                              | Vitest                                                          | `scripts/architecture.test.ts`                                    |
| Agent harness (instructions, settings, hooks, skills)     | Vitest                                                          | `scripts/harness.test.ts`                                         |

`pnpm arch` runs the fixtures and the layout checks; they and the harness test are also part of `pnpm test:root` and so of `pnpm check`.

## Changing a fitness function

- **Fixtures change in the same commit as the rule.** Each rule ARCH-01..08, ARCH-11 and ARCH-15 has at least one compliant snippet that passes and one violating snippet that must fail with that rule id. A rule change without fixture changes is incomplete; a fixture that stops failing means the rule broke. **[ARCH-13]**
- Fixtures are inline code strings linted at virtual paths (`ESLint#lintText` with `filePath`), not files on disk, so they never trip the repo's own lint. Zone rules need imports that resolve, so those fixtures write real files to a temp directory.
- **Message format:** `[ARCH-xx] <what is wrong>. See <doc>`, where `<doc>` is the `.claude/rules/` or `docs/adr/` file that explains the rule. The fixture tests assert the prefix. **[ARCH-14]** Core and third-party rules whose messages cannot be configured (size limits, `no-restricted-imports`, `no-restricted-globals`, import-x `no-restricted-paths`) are re-exported by the local plugin in `packages/eslint-config/plugin.js` under `family-herd/*`, with the configured message moved to the front; use those names, not the originals.
- **One builder owns each rule per app.** In flat config, a later object that sets the same rule replaces the earlier options for the files both match, silently. So `family-herd/no-restricted-imports`, `family-herd/no-restricted-paths`, `family-herd/no-restricted-globals` and `no-restricted-syntax` are set by exactly one builder per app (`apiConfig`, `webConfig`, `domainConfig`), composed from fragments inside `architecture.js`. App configs never add another object that sets one of these rules; extend the builder instead. The fixture suite also lints through the real config files to catch a silent override.
- Do not loosen a limit, add an `eslint-disable` or widen an ignore list to get a change through. If a rule is wrong, change the rule and its fixtures deliberately, in a commit of its own, and say why.

## Farm scope allowlist

`family-herd/sql-farm-scope` takes an `allowTables` option: `farms` and `users`, each with its reason in `apiConfig()`. To allow a table that is legitimately not farm-scoped:

1. Confirm with the developer; the default answer is "add `farm_id`".
2. Add the table name to `allowTables` in `apiConfig()` with a comment saying why.
3. Add a compliant fixture that queries the table without `farm_id`.

## Migrations

A migration on `main` is immutable: `scripts/check-migrations.ts` compares the branch with `origin/main` (not the PR base, because stacked PRs target other branches) and fails on modified, deleted or renamed migrations, on new ones that sort before the newest on `main`, and on any `-- Down Migration` section. **[ARCH-12]** See `database.md`.

## CI

- `.github/workflows/ci.yml` runs on every pull request against any base branch (stacked PRs), on pushes to `main` and when `deploy.yml` calls it: frozen install, commit lint over the PR range, `pnpm check`, coverage, `pnpm db:migrate` on an empty database, `pnpm check:migrations`, `pnpm smoke`, `pnpm audit --audit-level high --prod`. Separate jobs run `pnpm e2e` with `pnpm e2e:phone`, and `pnpm check:infra`, which needs Terraform. PostgreSQL 18 runs as a service on port 5442.
- `.github/workflows/deploy.yml` publishes, only for a version tag (`v1.2.3`) on a commit of `main`. It calls `ci.yml`; then the job `api` applies the migrations to the production database and publishes the API, and the job `web` runs `pnpm deploy:web`. A step that fails stops the ones after it. Nothing about production goes in `ci.yml`. The whole workflow is skipped while the repository variable `VITE_API_URL` is missing. Why: `docs/adr/0017-web-on-workers-static-assets.md` and `docs/adr/0018-api-on-workers.md`.
- Keep CI and local commands identical: CI calls `pnpm` scripts, never inline tool invocations that local runs would not repeat.
- Renovate pins Actions by digest and keeps them updated once its GitHub App is installed.

## Hooks and scripts

- Hook scripts in `.claude/hooks/` and root scripts are TypeScript run by Node type stripping. Each hook keeps its decision in a pure `decide(input, deps)` function with unit tests plus a thin stdin/stdout shell (`turn-start.ts` only records a fingerprint, tested in `lib.test.ts`); root scripts keep their logic in exported pure functions with tests.
- The edit guard (`pre-edit-guard.ts`) fails closed: it has `onFailure: "block"`, so if it cannot run (a Node without type stripping, a broken script) edits are blocked instead of slipping past the lockfile and migration checks.
- The other hooks never block on their own failure: a missing `node_modules`, or (for the stop gate) a Node older than `.nvmrc`, prints a clear message and exits 0. A Node too old to strip types cannot start them at all, which Claude Code reports as a non-blocking hook error.
- Hooks act only on files inside the repository; edits to memory, plan or scratch files elsewhere are ignored.
- The hook scripts are knip entry points (`knip.json`), since only Claude Code runs them.
- `scripts/` and `.claude/hooks/` are covered by `pnpm lint:root` and `pnpm typecheck:root`.
