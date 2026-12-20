# 2. Vitest as the only test runner

- Status: Accepted
- Date: 2026-12-20

## Context

The template ran two test runners: Jest (with `--experimental-vm-modules` and SWC transforms to handle ESM) for the apps, and `node --test` for root scripts and packages. Two runners mean two APIs, two configurations and two ways to mock. The web app is built with Vite, and the PWA in M3 will keep using it.

## Decision

- Vitest runs every test in every workspace and at the root. Jest, `@swc/jest`, `@swc/core`, the Jest configs and `node --test` scripts are removed.
- One `vitest.config.ts` per app plus a root config for scripts, shared packages and hooks, so Turborepo caches per app and each app has its own coverage thresholds. A package that needs its own thresholds (the domain package in M1) gets its own config.
- The API splits tests into a `unit` project and an `integration` project; integration tests run serially against the real PostgreSQL `app_test` database.
- The web app reuses its Vite config (`mergeConfig`) with jsdom and Testing Library.
- Tests import `describe`, `it`, `expect`, `vi` explicitly; no globals.
- Coverage thresholds: `packages/domain` 100% lines and branches, `apps/api` and `apps/web` 80% lines.

## Consequences

- One way to write, run and mock tests; native ESM and TypeScript without a transform step.
- The quick gate (`turbo run test:unit`) needs no database; `pnpm test` and `pnpm check` need `pnpm db:up`.
- `mockReset` in Vitest restores the original implementation, unlike Jest; tests written from Jest habits must account for it.
- The migration cost was small because only template tests existed.
