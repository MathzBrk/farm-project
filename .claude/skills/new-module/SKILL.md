---
name: new-module
description: Scaffold an empty API module (folders, module file, router) and mount it under /api. Developer-invoked only, because modules are part of the developer-owned model.
argument-hint: '[module-name]'
disable-model-invocation: true
allowed-tools: Read Write Edit Glob Grep
---

Create the API module `$ARGUMENTS`. Read `.claude/rules/backend-architecture.md` first.

## 1. Check the name

- `$ARGUMENTS` must be a single lowercase kebab-case word or phrase in the domain's language (see the glossary in `AGENTS.md`), for example `herd` or `animal-photos`. Stop and ask if it is empty, not kebab-case, or generic (`common`, `shared`, `utils`, `core`).
- Stop if `apps/api/src/modules/$ARGUMENTS/` already exists.
- Below, `<m>` is the kebab-case name and `<M>` the PascalCase form (`animal-photos` → `AnimalPhotos`).

## 2. Create the files

```
apps/api/src/modules/<m>/
  <m>.module.ts
  http/<m>.router.ts
  application/use-cases/.gitkeep
  application/ports/.gitkeep
  infrastructure/.gitkeep
```

Delete each `.gitkeep` when the first real file lands in its folder. Do not create use cases, ports, adapters, types or tables here; that is `/new-use-case` and `/new-migration`.

`http/<m>.router.ts`:

```ts
import { Router } from 'express';

/** HTTP routes of the <m> module. Thin: parse with @family-herd/contracts, call a use case, map the result. */
export function create<M>Router() {
  return Router();
}
```

`<m>.module.ts`:

```ts
import { create<M>Router } from './http/<m>.router';

/**
 * Composition root of the <m> module and its only public entry: other modules and
 * routes.ts import this file, never the folders below it.
 */
export function create<M>Module() {
  return { router: create<M>Router() };
}
```

The module takes no dependencies yet. `/new-use-case` adds them (for example `{ database }: { database: DatabaseAccess }`) when a use case needs them, so lint never sees an unused parameter.

## 3. Mount it

In `apps/api/src/routes.ts`, inside `createApiRouter`, add the module **after** `router.use(access.requireSession);`:

```text
router.use(create<M>Module().router);
```

with `import { create<M>Module } from './modules/<m>/<m>.module';`. Order matters: a router mounted before that line answers people who are not signed in. Stop and ask the developer if the module needs a public route.

The router is mounted without a path, so each of its routes starts with `/<m>`. Ask the developer if the URL path should differ from the module name.

## 4. Verify

Run `pnpm lint && pnpm typecheck && pnpm arch`. `scripts/architecture.test.ts` checks that the module has `<m>.module.ts`; ARCH-04 forbids other modules from importing anything but that file.

If the developer asks for a commit: `feat(api): add the <m> module`.
