# 8. Farm isolation

- Status: Accepted. ADR 0010 removes repositories: ARCH-11 now checks SQL in all of `apps/api/src`, and use cases take `farmId` in their input.
- Date: 2026-12-20

## Context

Version 1 serves one family's farm, but the data is organized per farm from day one so that a demo farm (M5) and other farms (M6) can share the same database. A query that forgets the farm would expose one family's herd to another. PostgreSQL row-level security would enforce this in the database, but it needs per-request session settings and policies that only pay off once other farms can sign up.

## Decision

- Every table has `farm_id`, except `farms` itself and `users` (a person may belong to several farms). Both are on the `sql-farm-scope` allowlist (M1).
- Every repository method takes `farmId` as a required input in its first parameter.
- A custom ESLint rule, `family-herd/sql-farm-scope` (ARCH-11), fails when an SQL statement in `modules/<m>/infrastructure` references a table without filtering or writing `farm_id`, unless the table is on an explicit allowlist, and when a public `*Repository` method lacks `farmId`.
- Row-level security per farm arrives with M6.

## Consequences

- Until M6, isolation relies on code, a static check and review. The static check reads SQL text; dynamic SQL or a join that filters the wrong table can slip past it, so reviews and integration tests must also cover farm scoping.
- Fakes in use case tests filter by `farmId` like the real repositories.
- Adding a table to the allowlist requires the developer's agreement and a fixture.
