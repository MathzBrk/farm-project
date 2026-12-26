---
paths:
  - 'packages/domain/**'
---

# Domain package

`packages/domain` holds the herd's business rules as plain types and pure functions. Both the API and the offline PWA import it, so an animal's state and the actions on its profile are computed the same way with or without a connection. Why: `docs/adr/0005-shared-domain-package.md`, `docs/adr/0004-functional-domain-oop-use-cases-and-adapters.md`.

**Modeling here is developer-owned during M1** (`docs/adr/0006-developer-led-modeling.md`). Do not add or reshape types, events, states or rules unless the developer asks for that specific change.

## Layout

One folder per bounded context: `packages/domain/src/<context>/`. Consumers import a context's public surface, not its internal files.

## Imports

Only relative imports inside the package. No npm packages (not even Zod), no `node:*`, no other workspace package, no app. A relative path that escapes the package (`../../contracts/...`) also fails. Test files (`*.test.ts`) may also import `vitest`, and nothing else. **[ARCH-01]**

Why: anything imported here ships to the phone and runs in both apps. Keeping the package dependency-free keeps it portable, small and trivially testable. `packages/domain/package.json` has no `dependencies` (checked by `scripts/architecture.test.ts`).

## Purity

Forbidden: `class`, `this`, `throw`, `new Date()` without arguments, `Date()`, `Date.now()`, `Math.random()`, `import()` inside the code (types included), and the globals `globalThis`, `process`, `fetch`, `console`, `window`, `document`, `localStorage`, `setTimeout`, `setInterval`, `crypto`, `performance`. **[ARCH-02]**

- **Ids and dates are inputs.** The caller passes `now`, ids and anything random. The same input always gives the same output, so offline and server results match and tests need no fake timers.
- **No exceptions.** Expected failures return the package's small in-house `Result` type; errors are typed values the UI can explain in plain pt-BR.
- **No IO.** Persistence, HTTP and storage belong to API adapters or the web app.
- **Immutable data.** Functions return new values; they never mutate their arguments. Prefer `readonly` types.

## Invariants the domain owns

- **State comes from events.** Breeding state and available actions are derived from the animal's recorded events. There is no setter and no stored status that could disagree with the history.
- **Calving dates are estimates.** Functions return a date range or an estimate type, never a value the UI could print as an exact day.
- **History can start in the past.** Events recorded from the old notebook carry their original dates; derivation must not assume events arrive in real time order.

## Style

- Name types and functions in the ubiquitous language (see the glossary in `AGENTS.md`): `Heifer`, `Insemination`, `expectedCalving`, not `Item`, `Record`, `processData`.
- Describe data with `type`, not `interface`, as in the API (enforced by lint).
- Prefer discriminated unions for states and events, with an exhaustive `switch` and a `never` check.
- Small functions; the size limits apply (**[ARCH-08]**).

## Tests

100% lines and branches, set in the package's `vitest.config.ts`. Pure functions need no mocks: build input values, assert output values. See `testing.md`.

## Enforced by

`domainConfig()` in `packages/eslint-config/architecture.js`, applied by the root `eslint.config.js` (ARCH-01, ARCH-02); `scripts/architecture.test.ts` (no dependencies); the package coverage threshold. Run `pnpm lint` and `pnpm arch`.
