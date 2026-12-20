# 1. PostgreSQL through `pg` and node-pg-migrate, forward-only migrations

- Status: Accepted
- Date: 2026-12-20
- Decision record: AD-003

## Context

The project README requires PostgreSQL accessed directly with the `pg` driver, without an ORM. The template shipped Prisma (client, generated code, schema, migrations, a `codegen` build step). The developer will write the relational model by hand in M1 and wants to learn and own the SQL. Production runs on Neon, where a rollback after data has been written is riskier than a corrective change.

## Decision

- Remove Prisma. The API has one `Database` adapter in `apps/api/src/platform/database.ts` wrapping a single `pg` pool; only infrastructure adapters and that file import `pg`.
- Schema changes are SQL migrations in `apps/api/migrations`, created and applied with node-pg-migrate (`db:migrate:create`, `db:migrate`), in one transaction with order checks.
- Migrations are forward-only: the migration template has no down section, no `down`/`redo`/`reset` script exists, and a migration that is on `main` is never edited, renamed or deleted.

## Consequences

- No automatic rollback. A mistake is fixed by a new migration, which is also how production would be fixed.
- `scripts/check-migrations.ts` (ARCH-12) fails CI when a migration on `main` changes, a new one sorts before the newest on `main`, or a down section appears. A PreToolUse hook blocks agents from editing merged migrations.
- No generated client: row types and mapping are written by hand in adapters. Queries must be parameterized; reviews and the `sql-farm-scope` rule look at raw SQL.
- No build-time code generation step remains in Turborepo.
