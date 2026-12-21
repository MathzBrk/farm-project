# Roadmap

**Current milestone:** M0 — Foundation
**Status:** Planning

Each milestone ends with `pnpm check` green on `main` and CI passing. Product milestones follow the order in the README.

---

## M0 — Foundation

**Goal:** turn the template into the Family Herd repository: no template leftovers, deterministic quality gates in CI, architecture enforced by fitness functions, and a harness that gives AI agents the right context. No business code yet.

### Features

**Template cleanup and rename** — PLANNED

- `@template` scope renamed to `@family-herd`, Docker Compose project renamed
- Prisma and the `Note` example removed; template bootstrap scripts and docs removed

**Database access without an ORM** — PLANNED

- `pg` connection pool, readiness check against PostgreSQL
- `node-pg-migrate` with forward-only SQL migrations (no tables yet)

**Test runner migration** — PLANNED

- Jest and `node:test` replaced by Vitest across every workspace
- Coverage thresholds per workspace

**Deterministic gates and CI** — PLANNED

- `pnpm check` runs format, lint, typecheck, tests, build, unused-code and duplication checks and the architecture checks
- GitHub Actions on every pull request, with a PostgreSQL service
- Commit message rules, dependency updates and audit, accessibility lint

**Architecture fitness functions** — PLANNED

- Pure domain package, API layering, module isolation, use case shape, size and complexity limits, farm scoping of SQL, immutable migrations
- Each rule proven by fixtures that must fail

**Agent harness** — PLANNED

- `AGENTS.md` (imported by `CLAUDE.md`), path-scoped rules in `.claude/rules/`
- Claude Code settings: permissions, hooks that run the gates, no AI attribution in commits
- Skills for recurring workflows, a read-only architecture reviewer, ADRs in `docs/adr/`

---

## M1 — Domain and data model

**Goal:** model the herd domain and its relational schema. Led by the developer.

### Features

**Domain model** — PLANNED

- Entities, value objects and domain events in `packages/domain`
- Breeding cycle derived from recorded events

**Relational model** — PLANNED

- First migrations; every table scoped by farm

---

## M2 — API and offline sync

**Goal:** the API exposes the herd use cases and a sync endpoint that the offline app can push to and pull from.

### Features

**Herd use cases over HTTP** — PLANNED
**Sync protocol (outbox push, cursor pull, idempotent)** — PLANNED
**Passwordless access (one-time link, long-lived session)** — PLANNED

---

## M3 — PWA with the approved screens

**Goal:** the installable app works in the pasture without a connection.

### Features

**PWA shell (manifest, service worker, install)** — PLANNED
**Local store and outbox (IndexedDB)** — PLANNED
**Approved screens in pt-BR** — PLANNED
**End-to-end tests, including offline scenarios** — PLANNED

---

## M4 — First version in use on the farm

**Goal:** the family replaces the paper notebook.

### Features

**Deploy pipeline (API on VPS with Docker Compose and Caddy, web on Cloudflare Pages, Neon, R2)** — PLANNED
**Importing the old notebook** — PLANNED

---

## M5 — Demo farm

**Goal:** visitors can try the app with sample data, isolated from real farms.

---

## M6 — Sign-up for other farms

**Goal:** other farms can create their own space.

### Features

**PostgreSQL row-level security per farm** — PLANNED
**Farm sign-up** — PLANNED

---

## Future considerations

- New farm features beyond the herd (the reason for the broader name)
- Bundle size budget and Lighthouse checks for the PWA
