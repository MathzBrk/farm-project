---
paths:
  - 'packages/contracts/**'
---

# Contracts package

`@family-herd/contracts` is the wire contract between the API and its clients (the PWA now, the sync protocol in M2). One Zod schema per request or response, used by both sides: the API parses input with it, the web app types and validates what it sends and receives. Why: when a field changes, both apps stop compiling in the same commit instead of breaking at runtime in the pasture.

## What belongs here

- Zod schemas for request bodies, params, query strings and responses, and their inferred types (`z.infer`).
- The error contract in `src/errors.ts`: `ErrorCode`, `FieldErrors`, `Problem`.
- Nothing else: no business rules (those are in `@family-herd/domain`), no HTTP client, no Express types, no database row types.

## Rules

- **Wire format, not domain format.** Dates and timestamps are ISO 8601 strings (`z.iso.date()` for a day, `z.iso.datetime()` for an instant), never `Date` objects, because JSON has no date type and the offline store keeps what was sent. Ids are uuid strings.
- **Validate at the edge.** Every value from outside (body, params, query) is parsed with a schema in `http/` before it reaches a use case. Constraints a user can break (required name, ear tag format) live in the schema, so the API and the app reject the same input.
- **Errors are RFC 9457 problem documents** (`application/problem+json`) with `type`, `title`, `status`, `detail`, a `code` from `ErrorCode` and, for `VALIDATION_FAILED`, `fields` keyed by the dotted path of the invalid input. Add a code here before the API uses it; clients must reference `ErrorCode`, not string literals.
- **Additive changes.** Phones may run an older app version offline for days. Add optional fields; do not rename or remove a field or an error code without a migration plan agreed with the developer.
- **Explicit exports.** Each entry point is listed in `package.json` `exports` (`./errors`, and one per area as they arrive). knip flags anything exported and unused.
- The package may depend on `zod` only and never imports from the apps (checked in review; no lint rule yet). Its tests also import `@family-herd/domain`, a dev dependency: `test/domain-match.test.ts` fails typecheck when a schema and its domain type drift apart.

## Tests

Unit tests for schemas that encode real constraints (accepts the valid shape, rejects each invalid case with the expected field). Plain type re-exports need no test.

## Enforced by

TypeScript in both apps (shared types), knip (`pnpm knip`, ARCH-09) and the `ErrorCode` lint rule in `apps/web`. Wire format and additive changes are checked in review (`architecture-reviewer`).
