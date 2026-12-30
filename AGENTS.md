# Family Herd — agent instructions

## Purpose

Family Herd is an offline-first mobile app (installable PWA) that replaces the paper notebook a family uses to manage its small cattle herd: animals with photos, the breeding cycle (insemination, pregnancy, calving, weaning), and animals that leave the farm. It is built for family members who are not comfortable with technology, so every screen favors large buttons, one question at a time, real photos and plain language. The name is broader than the herd because other farm features will come later.

The product description is in `README.md`; the milestones are in `docs/ROADMAP.md`.

## Commands

Run `nvm use` first: the repo needs the Node version in `.nvmrc`. Use pnpm only.

| Command                                                   | What it does                                                             |
| --------------------------------------------------------- | ------------------------------------------------------------------------ |
| `pnpm env:init`                                           | Creates the local `.env` files from the examples                         |
| `pnpm db:up` / `pnpm db:down`                             | Starts / stops the local PostgreSQL (host port 5442)                     |
| `pnpm db:migrate`                                         | Applies the SQL migrations in `apps/api/migrations`                      |
| `pnpm --filter @family-herd/api db:migrate:create <name>` | Creates a new, empty SQL migration                                       |
| `pnpm dev`                                                | Runs the API and the web app in watch mode                               |
| `pnpm test`                                               | All tests, including API integration tests (needs `pnpm db:up`)          |
| `pnpm test:coverage`                                      | Tests with coverage thresholds                                           |
| `pnpm arch`                                               | Architecture fitness function fixtures and layout checks                 |
| `pnpm knip`                                               | Unused files, exports, dependencies and catalog entries                  |
| `pnpm dup`                                                | Duplicated code (10+ lines outside tests)                                |
| `pnpm check`                                              | Every gate: format, lint, typecheck, tests, build, knip, dup             |
| `pnpm e2e`                                                | Playwright tests of the web app, as Android and iPhone (CI also runs it) |
| `pnpm e2e:phone`                                          | Playwright tests of the family's app with the real API (CI also runs it) |
| `pnpm smoke`                                              | Builds and runs the API against the database (CI also runs it)           |
| `pnpm check:migrations`                                   | Fails if a migration already on `main` was changed (CI also runs it)     |
| `pnpm check:infra`                                        | Checks the Terraform files in `infra/` (needs Terraform; also in CI)     |
| `pnpm deploy:web`                                         | Publishes the web app; only CI runs it (see "Hosting" in `README.md`)    |

If another PostgreSQL already uses port 5442, see "Local database" in `README.md` (`POSTGRES_PORT`, `TEST_DATABASE_URL`). Tests refuse any database not named `app_test`.

## Definition of done

A change is done when `pnpm check` passes (with `pnpm db:up` running). After each step, run the quick gate (lint, types, unit tests, root tests; no database needed):

```sh
pnpm lint && pnpm typecheck && pnpm exec turbo run test:unit && pnpm test:root
```

A change in a screen also needs `pnpm e2e` and the `check-screens` skill: used and compared with the design in both browsers. A change in `apps/web/src/phone` or in the sync also needs `pnpm e2e:phone` (with `pnpm db:up`).

Run `pnpm check` before you say you are finished. CI runs the same gates plus coverage, the Playwright tests, migrations on an empty database, `pnpm check:migrations`, `pnpm check:infra`, the smoke test, commit lint and audit. Do not claim success on a red gate; report the failure.

## Language

- Code, identifiers, comments, commits, docs, specs and agent rules: **English**.
- UI copy: **pt-BR**, plain language, no technical jargon. Write for someone who has never used an app like this.
- Name things in the domain's language (see the glossary), in English in code and in pt-BR on screen.

## Glossary (pt-BR ↔ English)

| pt-BR             | English                     | Notes                                                                                            |
| ----------------- | --------------------------- | ------------------------------------------------------------------------------------------------ |
| rebanho           | herd                        |                                                                                                  |
| fazenda / roça    | farm                        | Every record belongs to one farm                                                                 |
| animal            | animal                      |                                                                                                  |
| vaca              | cow                         | Female that has calved                                                                           |
| novilha           | heifer                      | Young female that has not calved yet                                                             |
| bezerro / bezerra | calf                        |                                                                                                  |
| raça              | breed                       |                                                                                                  |
| brinco            | ear tag                     | Optional; duplicates are blocked                                                                 |
| inseminação       | insemination                | Artificial insemination                                                                          |
| sêmen             | semen                       | Only the sire's name is recorded, at each insemination; there is no semen record                 |
| prenhe            | pregnant                    |                                                                                                  |
| vazia             | open                        | Not pregnant                                                                                     |
| parto             | calving                     |                                                                                                  |
| previsão de parto | expected calving date       | Always an estimate                                                                               |
| desmame           | weaning                     |                                                                                                  |
| aborto            | pregnancy loss              | The cow loses the pregnancy and is open again                                                    |
| natimorto         | stillborn                   | Counted in the calving; not an animal                                                            |
| mãe / pai / cria  | mother / father / offspring |                                                                                                  |
| nasceu na fazenda | born on the farm            | The family does not buy animals; those already there when the app started have no recorded birth |
| vendida ou morreu | sold or died                | The animal leaves the herd but stays in the records                                              |
| saiu da fazenda   | left the farm               | Filter for animals that were sold or died                                                        |
| registrado por    | registered by               | Who recorded an event                                                                            |
| anular            | void                        | Undo a record made by mistake; it stays but no longer counts                                     |
| anotação / diário | note / diary                | Free text about the farm or an animal; searchable                                                |

## Domain invariants

These hold everywhere: API, domain package, web app and database.

1. **State is derived from recorded events, never set by hand.** An animal's breeding state (open, inseminated, pregnant, nursing) and the actions offered on its profile are computed from its history. There is no "set status" operation.
2. **Calving dates are always estimates.** Show them as "around Dec 15" ("por volta de 15 de dez.") and group them as "in the next few days", "in the next few weeks", "later on". Never present an exact day.
3. **Every record is farm-scoped.** Every table has `farm_id` (except `farms` and `users`), every use case takes `farmId`, and every SQL statement filters or writes `farm_id`. See `docs/adr/0008-farm-isolation.md`.
4. **Every record shows who registered it.** The photo and the name of the farm are not records and have no author (`docs/adr/0019-farm-cover.md`, `docs/adr/0020-farm-name.md`).
5. **Offline-first.** The phone saves first and syncs later; the domain logic must run in the browser without the server. Past events (the old notebook) can be recorded with their original dates.

## Architecture at a glance

pnpm workspaces + Turborepo monorepo: an Express API (`apps/api`), a React + Vite PWA (`apps/web`), and shared packages (`packages/*`). PostgreSQL through `pg`, no ORM; SQL migrations with node-pg-migrate.

Where things live:

- **Domain** — `packages/domain/src/<context>/`: plain types and pure functions, shared by the API and the PWA. Imports nothing outside itself; no classes, `this`, `throw`, IO, clock or randomness (ids and dates are passed in). Created in M1.
- **Contracts** — `packages/contracts`: Zod schemas and error codes shared by the API and its clients.
- **API modules** — `apps/api/src/modules/<m>/`:
  - `application/use-cases/` — one class per file, dependencies through the constructor, one public method `execute`. They run their own SQL through `DatabaseAccess`; there are no repositories.
  - `application/ports/` — interfaces, only at a boundary with an external system other than the database (object storage, e-mail).
  - `infrastructure/` — adapter classes that implement a port (for example photo storage).
  - `http/` — thin Express routers: parse input with the contracts, call a use case, map the result.
  - `<m>.module.ts` — manual composition; the module's only public entry, mounted in `apps/api/src/routes.ts`.
- **API entry files** — `apps/api/src/main.ts` (a server, `pnpm dev`) and `worker.ts` (Cloudflare Workers). Only they know where the app runs: `docs/adr/0018-api-on-workers.md`.
- **API shared infrastructure** — `apps/api/src/platform/` (database, logger, errors, env). There is no `utils` folder.
- **Web** — `apps/web/src`; env only through `src/lib/env.ts`. The screens know only `src/herd/herd-context.ts`. `src/phone/` keeps the records and syncs them; `src/mock/` is the sample herd of `--mode sample`, and `src/demo/` the site for visitors (`--mode demo`).

Style: object-oriented use cases and adapters, functional domain. Abstraction rules:

- Interfaces only as ports to external systems other than the database. Never an interface for a use case.
- No base or abstract classes, no repositories, no DI container.
- Private class members use the `private` keyword, never `#names`.
- Files at most 500 lines (blank lines and comments excluded); functions at most 80 lines, complexity 10, depth 3, 4 parameters.
- DRY: extract on the second real repetition, not before. YAGNI: build what the current task needs, nothing speculative.

These rules are enforced by ESLint fitness functions that run with `pnpm lint`, and their fixtures run with `pnpm arch`. A failure prints `[ARCH-xx] … See <doc>`; read that doc. Details and the reasons behind them live in `.claude/rules/` (loaded by path) and `docs/adr/`; do not duplicate them here.

## Working agreement

- **Commits:** Conventional Commits, scope required, one of `api, web, domain, contracts, db, ci, harness, deps, repo, docs`. Example: `feat(api): add the calving use case`.
- **No AI attribution:** never add `Co-Authored-By` trailers, "Generated with" footers or similar to commits or pull requests. commitlint rejects them.
- **Stacked PRs:** work is delivered as small stacked pull requests with `gh stack` (`gh stack add`, `gh stack submit`, `gh stack sync`). Never force-push by hand; restack with `gh stack sync` / `gh stack rebase`. Stacks merge with rebase (`docs/adr/0009-stacked-prs-rebase-merge.md`).
- **Modeling is developer-owned during M1:** do not create entities, value objects, aggregates, tables or business modules unless the developer asks for that specific thing. If a task seems to need one, stop and ask.
- **Tests:** every test (unit, integration, end-to-end) follows Arrange, Act, Assert and calls the tested method directly, never through a wrapper (`.claude/rules/testing.md`). Never weaken, skip or delete a test to make it pass. Fix the code, or explain why the test is wrong and ask.
- **Migrations:** forward-only SQL. Never edit or delete a migration that is on `main`; fix it with a new migration.
- **Lockfile:** never edit `pnpm-lock.yaml` by hand; change dependencies with `pnpm add` / `pnpm remove`.
- **Secrets:** do not read real `.env` files. `.env.example` and `apps/api/.env.test` are safe.
- **Scope:** do what was asked. If you notice something else worth fixing, mention it instead of changing it.
