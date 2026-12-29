---
paths:
  - 'apps/api/src/**'
---

# Backend architecture

The API is a modular monolith. Each module owns one part of the business and hides it behind `<m>.module.ts`. Use cases and adapters are classes; business rules live in the pure domain package. Why: `docs/adr/0004-functional-domain-oop-use-cases-and-adapters.md` and `docs/adr/0010-sql-in-use-cases-without-repositories.md`.

## Layout

```
apps/api/src/
  main.ts, worker.ts   where the app runs: a server, or Cloudflare Workers
  platform/            shared infrastructure: database.ts, request-database.ts, logger.ts, errors.ts, env.ts
  routes.ts            mounts each module under /api
  modules/<m>/
    <m>.module.ts      manual composition; the module's only public entry
    application/
      use-cases/       one use case class per file
      queries/         SQL functions used by more than one use case
      ports/           interfaces to external systems other than the database
    infrastructure/    adapters that implement ports (object storage, e-mail)
    http/              Express routers
    cli/               commands the developer runs in a terminal
```

No `utils`, `helpers` or `common` folders. Shared infrastructure goes in `platform/`; shared business logic goes in `packages/domain`.

## Layers and imports

- `application` must not import `infrastructure`, `http`, `pg`, `express` or `@aws-sdk/*`. Use cases query the database through `DatabaseAccess` and reach other external systems through ports. **[ARCH-03]**
- `http` must not import `infrastructure`, `platform/database.ts`, `platform/request-database.ts` or `pg`. Routers only talk to use cases. **[ARCH-03]**
- Only `platform/database.ts` imports `pg`, and only `modules/<m>/infrastructure/` imports `@aws-sdk/*`. **[ARCH-03]**
- Module A imports module B only through `modules/B/B.module.ts`. Anything else couples A to B's internals. **[ARCH-04]**
- The API never imports from `apps/web`. Both apps may import `@family-herd/domain` and `@family-herd/contracts`. **[ARCH-05]**
- Business rules (state derivation, allowed actions, date estimates) belong in `packages/domain`, not in use cases, so the offline PWA runs the same rules.

## Use cases

- One exported class per file in `application/use-cases/`, with exactly one public method, `execute`. Type-only exports are allowed. **[ARCH-06]**
- Dependencies come in through the constructor and are stored in `private readonly` fields (see `platform/database.ts`). Private members use the `private` keyword, never a `#` name; lint rejects those. Constructor parameter properties are not allowed (`erasableSyntaxOnly`). No setters, no service locator, no DI container.
- A use case loads what it needs, calls domain functions, saves and returns a result. It runs its own SQL with `database.query()`. Expected business failures come back as values; the router maps them to problem documents.
- No repositories: a class or interface named `*Repository` fails lint. When a second use case needs the same query, extract a plain function to `application/queries/<name>.ts` that takes `database` and `farmId`. **[ARCH-07]**
- Every use case takes the `farmId` of the caller in its input and uses it in every query. See `database.md`.

## Ports and adapters

- A port is an `interface` in `application/ports/`, and only where the use case reaches an external system other than the database (object storage, e-mail, clock if it must be swapped). **[ARCH-07]**
- Data shapes are `type` aliases, not interfaces. `interface` outside `ports/` fails lint. **[ARCH-07]**
- An adapter is a class in `infrastructure/` that `implements` one port, for example `R2PhotoStorage implements PhotoStorage`.
- No `abstract class`, no base classes (a class may extend only `Error`). Duplication between two adapters is solved by a plain function, not inheritance. **[ARCH-07]**

## HTTP

- Routers in `http/` are thin: parse `req.body` / `params` / `query` with the Zod schemas from `@family-herd/contracts` (via `parse` in `platform/errors.ts`), call one use case, map the result to the wire format.
- Errors are RFC 9457 problem documents built by `platform/errors.ts`. Express 5 forwards rejected promises, so no `try/catch` in handlers.
- No business decisions in routers: if an `if` is about cattle, it belongs in the domain.

## Where it runs

`main.ts` and `worker.ts` build the same app and give it what depends on the host: the database and the counter of sign-in attempts. Only they choose it. What works on one host stays in `platform/request-database.ts` and `modules/access/http/limit-attempts-by-counter.ts`; use cases, SQL and the other routes do not know. On Workers, code outside a request cannot open connections, set timers or generate random values, and nothing in memory is shared between requests. Why: `docs/adr/0018-api-on-workers.md`.

## Composition

`<m>.module.ts` builds the adapters, passes them and the database to the use cases and returns the router (and anything another module may call). `routes.ts` adds one `router.use` line per module. This is the only place `new` is called on adapters and use cases.

## Size

Files at most 500 lines (blank lines and comments excluded), functions at most 80 lines, complexity 10, depth 3, 4 parameters (group the rest in an object). **[ARCH-08]** If a file grows past the limit, split it by responsibility, not into `part1`/`part2`.

## Enforced by

`apps/api/eslint.config.ts` through `apiConfig()` in `packages/eslint-config/architecture.js` (ARCH-03, 04, 05, 07), the `family-herd/use-case-shape` rule (ARCH-06), `base.js` (ARCH-08), and `scripts/architecture.test.ts` (every module has `<m>.module.ts`). Run `pnpm lint` or `pnpm arch`.
