---
name: new-migration
description: Create a forward-only SQL migration in apps/api/migrations with node-pg-migrate and check it against the farm scoping and naming conventions. Developer-invoked only.
argument-hint: '[kebab-case-name]'
disable-model-invocation: true
allowed-tools: Read Write Edit Glob Grep Bash(pnpm --filter @family-herd/api db:migrate:create *)
---

Create the migration `$ARGUMENTS`. Read `.claude/rules/database.md` first.

## 1. Check the name

`$ARGUMENTS` is kebab-case and says what the migration does: `create-animals`, `add-ear-tag-to-animals`. Stop and ask if it is empty or vague (`update`, `fix`, `changes`).

## 2. Create the file

```sh
pnpm --filter @family-herd/api db:migrate:create $ARGUMENTS
```

This writes `apps/api/migrations/<utc-timestamp>_$ARGUMENTS.sql` from `apps/api/db/migration-template.sql`. Never create or rename the file by hand: the timestamp orders migrations, and a new one must sort after the newest on `main` (ARCH-12).

## 3. Write the SQL

Write the statements the developer asked for under `-- Up Migration`. Do not design tables or columns that were not asked for.

- **No down section.** Never add `-- Down Migration`; migrations are forward-only and `pnpm check:migrations` rejects it.
- **Farm scope.** Every new table has `farm_id uuid NOT NULL` referencing `farms`, and its foreign keys to other farm-scoped tables include `farm_id`. The only exceptions are `farms` and `users`. A table that is truly not farm-scoped needs the developer's agreement and an entry in the `sql-farm-scope` allowlist (see `.claude/rules/quality-gates.md`).
- **Ids:** `id uuid PRIMARY KEY`, with no default: ids are UUIDv7 generated on the phone.
- **Time:** `timestamptz` for instants (`created_at timestamptz NOT NULL DEFAULT now()`), `date` for calendar days.
- **Authorship and undo:** `registered_by`, `registered_at`, `created_at`, and `voided_at` / `voided_by` when the record can be undone. See `.claude/rules/database.md`.
- **Names:** snake_case, plural table names, explicit constraint names (`animals_farm_id_ear_tag_key`) so errors can be mapped to codes.
- Prefer additive, backward-compatible changes; phones may run an older app version offline for days.

Skeleton for a new table (replace every placeholder; ask about anything unclear):

```sql
-- Up Migration
CREATE TABLE <table> (
  id uuid PRIMARY KEY,
  farm_id uuid NOT NULL REFERENCES farms (id),
  -- columns the developer asked for, for example:
  -- animal_id uuid NOT NULL,
  registered_by uuid NOT NULL,
  registered_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  voided_at timestamptz,
  voided_by uuid,
  CONSTRAINT <table>_farm_id_id_key UNIQUE (farm_id, id), -- only if other tables point here
  -- CONSTRAINT <table>_animal_id_fkey FOREIGN KEY (farm_id, animal_id) REFERENCES animals (farm_id, id),
  CONSTRAINT <table>_registered_by_fkey FOREIGN KEY (farm_id, registered_by) REFERENCES memberships (farm_id, user_id),
  CONSTRAINT <table>_voided_by_fkey FOREIGN KEY (farm_id, voided_by) REFERENCES memberships (farm_id, user_id),
  CONSTRAINT <table>_voided_check CHECK ((voided_at IS NULL) = (voided_by IS NULL))
);

-- Only when no UNIQUE key above starts with farm_id: foreign keys create no index.
CREATE INDEX <table>_farm_id_idx ON <table> (farm_id);
```

## 4. Apply and verify

```sh
pnpm db:up
pnpm db:migrate
pnpm check
```

Integration tests apply migrations to `app_test` in their global setup, so `pnpm check` also proves the migration runs from an empty database.

## 5. After it is on `main`

The file is frozen. The PreToolUse hook blocks edits and CI fails on any change, rename or deletion. Fix mistakes with a new migration.
