# 5. The domain lives in a shared package

- Status: Accepted
- Date: 2026-12-20

## Context

The app is offline-first: in the pasture there is often no connection, yet the profile of a cow must show only the actions that make sense for her current state, and the home screen must answer "who is about to calve?". That state is derived from recorded events. If the derivation lived only in the API, the PWA would either need the server or duplicate the rules.

## Decision

- Pure domain code lives in `packages/domain` (`@family-herd/domain`), imported by both `apps/api` and `apps/web`.
- The package has no runtime dependencies and imports nothing outside itself (ARCH-01), and stays pure (ARCH-02), so it runs identically in Node and in the browser.
- The package is created in M1, with the model. The foundation only configures its lint rules and layout checks; M1 adds `packages/domain/vitest.config.ts` with `thresholds: { lines: 100, branches: 100 }` and a `test:coverage` script.

## Consequences

- One implementation of the breeding rules; offline and server results agree as long as both run the same version.
- An older app version on a phone that has been offline may run older rules; the sync protocol (M2) must tolerate that.
- Anything that needs IO, time or randomness is passed in by the caller, which keeps the package easy to test and slightly more verbose to call.
- Until M1, the domain rules and checks match no files and pass trivially.
