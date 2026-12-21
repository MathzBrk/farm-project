# 10. SQL in use cases, without repositories

- Status: Accepted. Replaces the PostgreSQL port and adapter of ADR 0004 and the repository rule of ADR 0008.
- Date: 2026-12-21

## Context

ADR 0004 put a port and a repository class between each use case and PostgreSQL. The business rules already live in the pure domain package, so a repository would only wrap SQL. It would also make transactions harder to read: a use case that writes two things needs the same connection in two repositories, which means passing the connection through every method or hiding it. No business module exists yet, so changing this now costs little.

## Decision

- A use case receives `Database` (`apps/api/src/platform/database.ts`) in its constructor and runs its own SQL with `database.query()`.
- There are no repository classes or interfaces (ARCH-07). Only `platform/database.ts` imports `pg`, and routers cannot import `Database` (ARCH-03).
- When the same query is needed a second time, it becomes a plain function in the module's `application/queries/`.
- Ports and adapters remain for other external systems, such as photo storage and e-mail.
- Transactions are explicit. `Database.transaction()` is added with the first use case that must write two things atomically, in this shape:

  ```ts
  await this.database.transaction(
    async (tx) => {
      await tx.query('INSERT INTO ...', [...]);
      await tx.query('INSERT INTO ...', [...]);
    },
    { isolation: 'serializable' }, // optional; PostgreSQL's default is read committed
  );
  ```

## Consequences

- The farm scope check (ARCH-11) covers SQL in all of `apps/api/src`, no longer only `infrastructure/`. The check that repository methods take `farmId` is gone, because there are no repositories.
- Use cases that use the database are tested against the real PostgreSQL. These tests are slower than tests with fakes, but they cover the SQL. Business rules keep fast unit tests in the domain package.
- When `transaction()` is written:
  - All statements of a transaction use the same client, which is always released.
  - The client needs its own `error` listener. The pool's listener covers only idle clients, so a connection lost between two queries would otherwise stop the API.
  - `repeatable read` and `serializable` can fail with SQLSTATE `40001`, and the whole transaction must then be repeated.
  - Calling `this.database.query()` inside the callback runs outside the transaction without an error. Add a lint rule for it in the same change.
