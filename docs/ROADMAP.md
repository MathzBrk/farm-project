# Roadmap

**Current milestone:** M3 — PWA with the approved screens
**Status:** Every feature is done; what needs real phones and HTTPS is still to be checked

Each milestone ends with `pnpm check` green on `main` and CI passing. Product milestones follow the order in the README.

---

## M0 — Foundation

**Goal:** turn the template into the Family Herd repository: no template leftovers, deterministic quality gates in CI, architecture enforced by fitness functions, and a harness that gives AI agents the right context. No business code yet.

### Features

**Template cleanup and rename** — DONE

- `@template` scope renamed to `@family-herd`, Docker Compose project renamed
- Prisma and the `Note` example removed; template bootstrap scripts and docs removed

**Database access without an ORM** — DONE

- `pg` connection pool, readiness check against PostgreSQL
- `node-pg-migrate` with forward-only SQL migrations (no tables yet)

**Test runner migration** — DONE

- Jest and `node:test` replaced by Vitest across every workspace
- Coverage thresholds per workspace

**Deterministic gates and CI** — DONE

- `pnpm check` runs format, lint, typecheck, tests, build, unused-code and duplication checks and the architecture checks
- GitHub Actions on every pull request, with a PostgreSQL service
- Commit message rules, dependency updates and audit, accessibility lint

**Architecture fitness functions** — DONE

- Pure domain package, API layering, module isolation, use case shape, size and complexity limits, farm scoping of SQL, immutable migrations
- Each rule proven by fixtures that must fail

**Agent harness** — DONE

- `AGENTS.md` (imported by `CLAUDE.md`), path-scoped rules in `.claude/rules/`
- Claude Code settings: permissions, hooks that run the gates, no AI attribution in commits
- Skills for recurring workflows, a read-only architecture reviewer, ADRs in `docs/adr/`

---

## M1 — Domain and data model

**Goal:** model the herd domain and its relational schema. Led by the developer.

### Features

**Domain model** — DONE

- Entities and rules in `packages/domain`, shared by the API and the PWA
- Breeding cycle derived from recorded events

**Relational model** — DONE

- First migrations; every table scoped by farm

---

## M2 — API and offline sync

**Goal:** the API exposes the herd use cases and a sync endpoint that the offline app can push to and pull from.

### Features

**Herd use cases, reached through the sync** — DONE

**Sync protocol (outbox push, full pull, idempotent)** — DONE

- Decisions in `docs/adr/0011-sync-by-operations.md`
- A cursor pull comes later, if the farm's data grows too large to send whole

**Passwordless access (one-time link, long-lived session)** — DONE

- Farms, people and invitations are created by a script; decisions in `docs/adr/0012-access-without-passwords.md`

---

## M3 — PWA with the approved screens

**Goal:** the installable app works in the pasture without a connection.

### Features

**PWA shell (manifest, service worker, install)** — DONE

- Still to check by hand on a real Android and a real iPhone, which needs HTTPS

**Local store and outbox (IndexedDB)** — DONE

- Decisions in `docs/adr/0013-phone-store-and-replay.md`

**Photo files** — DONE

- The files go straight to Cloudflare R2, in buckets described with Terraform: `docs/adr/0014-photos-straight-to-r2.md`
- The phone takes, keeps, sends and receives them, also those taken without internet: `docs/adr/0016-photos-on-the-phone.md`
- A photo opens in full screen, where the family chooses the main one or deletes it
- The family changes the photo of the farm in "Ajustes": `docs/adr/0019-farm-cover.md`
- And its name: `docs/adr/0020-farm-name.md`
- Still to check by hand on a real Android and a real iPhone, against the development bucket

**Approved screens in pt-BR** — DONE

- Every screen of the design in `apps/web`

**End-to-end tests, including offline scenarios** — DONE

- `pnpm e2e` covers the main flows and every screen with larger text, on the sample herd
- `pnpm e2e:phone` covers the app of the family with the real API: two phones, photos, a refused record, the end of a session and opening without internet

---

## M4 — First version in use on the farm

**Goal:** the family replaces the paper notebook.

### Features

**Deploy pipeline (API and web on Cloudflare Workers, Neon, R2)** — IN PROGRESS

- Web: the configuration and the deploy workflow are ready, `docs/adr/0017-web-on-workers-static-assets.md`. It waits for the DNS of the domain, the Cloudflare credentials and the API.
- API: runs on Workers and on a server, `docs/adr/0018-api-on-workers.md`. The deploy workflow applies the migrations and publishes it. Missing: the Cloudflare and Neon accounts, and the CPU time of a large push

**Importing the old notebook** — PLANNED

---

## M5 — Demo farm

**Goal:** visitors can try the app with sample data, isolated from real farms.

### Features

**Site for visitors, only in the browser** — IN PROGRESS

- Decisions in `docs/adr/0021-demo-in-the-browser.md`
- Missing: the first publication, and the button that leads to it in the entry screen of the app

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
