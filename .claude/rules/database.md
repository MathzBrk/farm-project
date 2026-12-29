---
paths:
  - 'apps/api/migrations/**'
  - 'apps/api/db/**'
  - 'apps/api/src/**/application/**'
  - 'apps/api/src/platform/database.ts'
---

# Database and migrations

PostgreSQL 18 through the `pg` driver, no ORM. Schema changes are SQL migrations run by node-pg-migrate, forward-only. Why: `docs/adr/0001-pg-node-pg-migrate-forward-only.md` and `docs/adr/0010-sql-in-use-cases-without-repositories.md`.

**Relational modeling is developer-owned during M1** (`docs/adr/0006-developer-led-modeling.md`). Do not create tables, columns or migrations unless the developer asks for that specific change. The developer uses `/new-migration`.

## Access

- `platform/database.ts` holds `Database`, a `pg` pool. A server has one for the whole process; on Cloudflare Workers, `RequestDatabase` creates one for each request (`docs/adr/0018-api-on-workers.md`). Use cases receive either through their constructor, as `DatabaseAccess`, and run their own SQL with `database.query()`; nothing else creates a pool or a client.
- Only `platform/database.ts` imports `pg`. **[ARCH-03]**
- One statement is already atomic and needs no transaction. Writes that must succeed together go in `database.transaction(async (tx) => { … })`, all through `tx`; lint rejects `database` inside the callback, because it would write outside the transaction. Throwing rolls back; returning commits, so return a business failure before the first write. Above `read committed`, the caller must repeat the whole transaction on SQLSTATE `40001`. Never send `BEGIN` through `database.query()`, because each call may use a different connection.
- **An operation of the sync runs inside `processOnce`, the first thing in its transaction** (`apps/api/src/modules/herd/application/operation.ts`). A repeat gets the first outcome. Its lock comes before the lock of any animal: in the other order, two operations could wait for each other. Why: `docs/adr/0015-operations-run-once.md`.
- **Lock the animal before reading its history.** A use case that changes an animal or its events first runs `SELECT … FROM animals WHERE farm_id = $1 AND id = $2 FOR UPDATE`, inside `processOnce`, then reads the events, calls the domain and writes. A second operation on the same animal waits and reads the updated data. This works only if every such use case does it; the isolation level stays `read committed`.
- Always parameterized queries (`$1`, `$2`). Never build SQL by concatenating or interpolating values: a value inside the text can change the statement (SQL injection). Only constants of the same file that hold fixed text may be interpolated, such as a shared column list; for a table or an order that varies, choose between whole statements. Lint does not follow text through functions (`join`, `replace`), object properties or a second variable, so review still checks those. **[ARCH-15]**
- Map rows to domain or contract types next to the query; snake_case columns never leave the use case or query function.
- Query logs at `debug` include the SQL and its duration, never the parameters (they may hold personal data).

## Farm isolation

Every record belongs to one farm, and one family must never see another farm's animals. Until row-level security arrives (M6) isolation depends on code, so it is checked statically. Why: `docs/adr/0008-farm-isolation.md`.

- Every table has a `farm_id uuid NOT NULL` column, except `farms` itself and `users` (a person may belong to several farms; `memberships` ties them to one).
- Every SQL statement in `apps/api/src` that references a table filters by or writes `farm_id`. **[ARCH-11]**
- Every use case takes `farmId` in its input, from the authenticated request, and passes it to every query. Review checks this; lint only sees the SQL text.
- A table that is legitimately not farm-scoped goes on the `allowTables` list of `family-herd/sql-farm-scope`, with the reason, after the developer agrees. See `quality-gates.md`.

## Migrations

- Create one with `pnpm --filter @family-herd/api db:migrate:create <name>` (kebab-case name describing the change). It uses `apps/api/db/migration-template.sql`, which has no down section.
- SQL only, under `-- Up Migration`. Never add a `-- Down Migration` section: node-pg-migrate refuses to revert files without it, and `pnpm check:migrations` rejects files with it. **[ARCH-12]**
- **Forward-only.** A migration that exists on `main` is never edited, renamed or deleted. Fix mistakes with a new migration. The PreToolUse hook blocks edits; CI fails on them. **[ARCH-12]**
- A new migration must sort after the newest one on `main`. If someone merged a later one meanwhile, recreate yours with a new timestamp. **[ARCH-12]**
- **The API that is already running must work with the new schema.** For each version, CI applies the migrations and only then publishes the API, so the old version runs on the new tables for some moments, or for longer if publishing fails. Remove or rename a column in two versions: in the first the API stops using it, and in a later one a migration removes it. Two pull requests published in the same version are not enough.
- Conventions for new tables:
  - `id uuid PRIMARY KEY` with **no default**: ids are UUIDv7 generated on the phone, so a record keeps its id while it waits offline. `processed_operations` is the exception: its key is `(farm_id, id)`, so an operation id used on another farm is never found nor refused (`docs/adr/0015-operations-run-once.md`).
  - Timestamps are `timestamptz`; dates without time (an insemination date) are `date`.
  - Every farm-scoped record except `memberships` (which only ties a user to a farm), `invitations` and `sessions` (created by the developer's script and by signing in, not by the family), and `processed_operations` (what the server answered, not something the family recorded) has `registered_by uuid NOT NULL` and `registered_at timestamptz NOT NULL` (who recorded it, by the phone's clock), and `created_at timestamptz NOT NULL DEFAULT now()` (when it reached the server).
  - A record that can be undone has `voided_at timestamptz` and `voided_by uuid`, set together (`<table>_voided_check`). Voided rows stay, so other phones learn about the undo; queries filter `voided_at IS NULL`.
  - Foreign keys between farm-scoped tables include `farm_id`: `FOREIGN KEY (farm_id, animal_id) REFERENCES animals (farm_id, id)`, and the author's `FOREIGN KEY (farm_id, registered_by) REFERENCES memberships (farm_id, user_id)`. The target needs `UNIQUE (farm_id, id)`. A record can then never point to another farm.
  - Every farm-scoped table has a non-partial index that starts with `farm_id`. A `UNIQUE` key such as `UNIQUE (farm_id, id)` is one; a foreign key creates no index, and a partial index serves only queries that repeat its `WHERE`. Otherwise add `CREATE INDEX <table>_farm_id_<columns>_idx ON <table> (farm_id, …)`. Checked by `apps/api/test/schema-farm-scope.integration.test.ts`.
  - Name constraints explicitly (`<table>_<columns>_key`, `_fkey`, `_check`) so errors can be mapped.
- Migrations run in one transaction with order checks (`pnpm db:migrate`). Integration tests apply them to `app_test` before running.

## Enforced by

`family-herd/sql-farm-scope` (ARCH-11), `family-herd/sql-parameters` (ARCH-15) and `apiConfig()` (ARCH-03) in `packages/eslint-config/architecture.js`; `scripts/check-migrations.ts` via `pnpm check:migrations` in CI (ARCH-12); the `pre-edit-guard` hook for agents.
