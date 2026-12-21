---
paths:
  - 'apps/api/src/**'
---

# Backend architecture

The API is a modular monolith. Each module owns one part of the business and hides it behind `<m>.module.ts`. Use cases and adapters are classes; business rules live in the pure domain package. Why: `docs/adr/0004-functional-domain-oop-use-cases-and-adapters.md`.

## Layout

```
apps/api/src/
  platform/            shared infrastructure: database.ts, logger.ts, errors.ts, env.ts
  routes.ts            mounts each module under /api
  modules/<m>/
    <m>.module.ts      manual composition; the module's only public entry
    application/
      use-cases/       one use case class per file
      ports/           interfaces to external systems
    infrastructure/    adapters that implement ports (pg, object storage, e-mail)
    http/              Express routers
```

No `utils`, `helpers` or `common` folders. Shared infrastructure goes in `platform/`; shared business logic goes in `packages/domain`.

## Layers and imports

- `application` must not import `infrastructure`, `http`, `pg`, `express` or `@aws-sdk/*`. Use cases depend on ports, so they can be tested with fakes and the storage can change without touching them. **[ARCH-03]**
- `http` must not import `infrastructure` or `pg`. Routers only talk to use cases. **[ARCH-03]**
- `pg` and `@aws-sdk/*` are imported only in `modules/<m>/infrastructure/` and `platform/database.ts`. **[ARCH-03]**
- Module A imports module B only through `modules/B/B.module.ts`. Anything else couples A to B's internals. **[ARCH-04]**
- The API never imports from `apps/web`. Both apps may import `@family-herd/domain` and `@family-herd/contracts`. **[ARCH-05]**
- Business rules (state derivation, allowed actions, date estimates) belong in `packages/domain`, not in use cases, so the offline PWA runs the same rules.

## Use cases

- One exported class per file in `application/use-cases/`, with exactly one public method, `execute`. Type-only exports are allowed. **[ARCH-06]**
- Dependencies come in through the constructor and are stored in `readonly #private` fields (see `platform/database.ts`). Constructor parameter properties are not allowed (`erasableSyntaxOnly`). No setters, no service locator, no DI container.
- A use case loads what it needs through ports, calls domain functions, saves through ports and returns a result. Expected business failures come back as values; the router maps them to problem documents.
- Every use case and every repository call carries the `farmId` of the caller. See `database.md`.

## Ports and adapters

- A port is an `interface` in `application/ports/`, and only where the use case reaches an external system (database, object storage, e-mail, clock if it must be swapped). **[ARCH-07]**
- Data shapes are `type` aliases, not interfaces. `interface` outside `ports/` fails lint. **[ARCH-07]**
- An adapter is a class in `infrastructure/` that `implements` one port, for example `PgAnimalRepository implements AnimalRepository`.
- No `abstract class`, no base classes (a class may extend only `Error`), no generic `Repository<T>`. Duplication between two adapters is solved by a plain function, not inheritance. **[ARCH-07]**

## HTTP

- Routers in `http/` are thin: parse `req.body` / `params` / `query` with the Zod schemas from `@family-herd/contracts` (via `parse` in `platform/errors.ts`), call one use case, map the result to the wire format.
- Errors are RFC 9457 problem documents built by `platform/errors.ts`. Express 5 forwards rejected promises, so no `try/catch` in handlers.
- No business decisions in routers: if an `if` is about cattle, it belongs in the domain.

## Composition

`<m>.module.ts` builds the adapters, injects them into the use cases and returns the router (and anything another module may call). `routes.ts` adds one `router.use` line per module. This is the only place `new` is called on adapters and use cases.

## Size

Files at most 500 lines (blank lines and comments excluded), functions at most 80 lines, complexity 10, depth 3, 4 parameters (group the rest in an object). **[ARCH-08]** If a file grows past the limit, split it by responsibility, not into `part1`/`part2`.

## Enforced by

`apps/api/eslint.config.ts` through `apiConfig()` in `packages/eslint-config/architecture.js` (ARCH-03, 04, 05, 07), the `family-herd/use-case-shape` rule (ARCH-06), `base.js` (ARCH-08), and `scripts/architecture.test.ts` (every module has `<m>.module.ts`). Run `pnpm lint` or `pnpm arch`.
