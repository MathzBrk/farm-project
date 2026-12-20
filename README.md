# Project template

A monorepo starting point for a TypeScript REST API on Express and a React web app, with the tooling decisions already made and wired together: pnpm + Turborepo, Express 5 with Zod-validated routes and RFC 9457 error responses, Prisma on Postgres, structured logging, strict linting, git hooks and tests from day one.

The API layer is deliberately plain Express. GraphQL, tRPC or an OpenAPI generator are per-project choices: add one when a project needs it.

It ships with a tiny vertical example (`Note`: list, create and delete) that shows every layer. Remove it with [docs/BOOTSTRAP.md](docs/BOOTSTRAP.md) when you start a real project.

## Stack

| Area            | Choice                                                                     |
| --------------- | -------------------------------------------------------------------------- |
| Runtime         | Node.js 26 (`.nvmrc`)                                                      |
| Package manager | pnpm 11 (workspaces + `catalog:` for shared versions)                      |
| Monorepo tasks  | Turborepo 2                                                                |
| Language        | TypeScript 6.0 (strict, `erasableSyntaxOnly`, `verbatimModuleSyntax`)      |
| API             | Express 5 (REST), Helmet, CORS                                             |
| Database        | PostgreSQL 18 (Docker) + Prisma 7 (`@prisma/adapter-pg`)                   |
| Codegen         | Prisma Client (`prisma generate`)                                          |
| Validation      | Zod 4 (environment, request body, params and query)                        |
| Logging         | Pino 10 + pino-http (API), small leveled logger with pluggable sink (web)  |
| Web             | Vite 8 + React 19, `fetch` through a small typed HTTP client               |
| Tests           | Jest 30 + SWC, Testing Library, supertest, plus an end-to-end smoke script |
| Quality         | ESLint 10 (type-aware), Prettier 3, Husky + lint-staged + commitlint       |

Versions are pinned in `pnpm-workspace.yaml` (`catalog:`). Some pins are deliberate and should not follow `latest` yet; see [Version pins](#version-pins).

## Prerequisites

- **Node.js 26.** The repo has a `.nvmrc`, so `nvm use` (or `fnm use`, or `mise use`) picks the right version. Installing with any other major fails on purpose.
- **pnpm 11.** Install it with `npm install -g pnpm@11`. Running `npm install` or `yarn` is blocked.
- **Docker** with Compose, for Postgres.

## Quickstart

```bash
pnpm install        # dependencies + git hooks
pnpm env:init       # copies apps/*/.env.example to apps/*/.env (never overwrites)
pnpm db:up          # Postgres 18 on localhost:5433 (databases: app, app_test)
pnpm db:migrate     # applies Prisma migrations to the dev database
pnpm db:seed        # sample notes
pnpm dev            # API on :4000, web on :5173
```

Open http://localhost:5173. The API answers directly at http://localhost:4000/api/notes.

Before opening a pull request, run:

```bash
pnpm check          # format check, lint, typecheck, tests, build (needs `pnpm db:up`)
pnpm smoke          # builds and runs API + web against app_test, end to end
```

## Scripts

Run these from the repository root.

| Script                                | What it does                                                                                                 |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `pnpm dev`                            | API (`tsx watch`) + web (Vite)                                                                               |
| `pnpm build`                          | Builds the API (tsdown → `apps/api/dist`) and the web app (Vite → `apps/web/dist`)                           |
| `pnpm check`                          | `format:check`, then lint, typecheck, test and build for every workspace                                     |
| `pnpm lint` / `pnpm typecheck`        | ESLint / `tsc` for apps, packages and root scripts                                                           |
| `pnpm test`                           | Jest in every workspace (API integration tests need `pnpm db:up`)                                            |
| `pnpm test:coverage`                  | Tests with coverage; fails below 80% of lines                                                                |
| `pnpm codegen`                        | `prisma generate` (Prisma Client into `apps/api/src/generated`)                                              |
| `pnpm smoke`                          | End-to-end check: built API + `vite preview` proxy + Postgres (`app_test`)                                   |
| `pnpm knip`                           | Reports unused files, exports and dependencies (config: `knip.json`)                                         |
| `pnpm format` / `pnpm format:check`   | Prettier write / check                                                                                       |
| `pnpm env:init`                       | Creates missing `apps/*/.env` files from the examples                                                        |
| `pnpm template:init <name> [--clean]` | Renames the `@template` scope and Compose project; `--clean` also removes the `Note` example (see BOOTSTRAP) |
| `pnpm db:up` / `pnpm db:down`         | Starts / stops the Postgres container (data is kept in a named volume)                                       |
| `pnpm db:migrate`                     | `prisma migrate dev` (creates and applies migrations)                                                        |
| `pnpm db:seed`                        | Idempotent sample data                                                                                       |
| `pnpm db:studio`                      | Prisma Studio                                                                                                |
| `pnpm db:reset`                       | Drops the dev database and re-applies migrations (does not seed)                                             |

Codegen runs automatically before `dev`, `lint`, `typecheck`, `test` and `build` (Turborepo dependency), so a fresh clone never needs a manual `pnpm codegen`.

## Structure

```
apps/
  api/                       @template/api — Express + Prisma
    prisma/                  schema.prisma, migrations, seed.ts
    src/
      main.ts                bootstrap: env → logger → prisma → app → listen → graceful shutdown
      app.ts                 createApp(): middleware, routers, 404 and error handler (no listen; used by tests)
      routes.ts              mounts every module router under /api
      env.ts  logger.ts  db.ts  errors.ts
      http/health.ts         GET /healthz (liveness), GET /readyz (database check)
      modules/<module>/      <module>.routes.ts, .service.ts, tests
    test/                    integration tests (Postgres app_test) and helpers
  web/                       @template/web — Vite + React
    src/
      lib/                   env (the only reader of import.meta.env), logger, http (fetch client)
      components/            ErrorBoundary
      features/<feature>/    api.ts (typed calls), hooks, components, tests
packages/
  contracts/                 @template/contracts — API contract shared by api and web (TypeScript source)
    src/errors.ts            ErrorCode, Problem (RFC 9457), FieldErrors
    src/<module>.ts          request Zod schemas + response types for one module
  tsconfig/                  base.json, node.json, react.json
  eslint-config/             flat configs: base, node, react
scripts/                     env-init.ts, smoke.ts (run directly by Node 26)
docker-compose.yml           Postgres 18 (+ app_test created on first start)
```

Generated files (`**/generated/**`, `*.generated.*`) are git-ignored, excluded from lint and formatting, and read-only in VS Code.

## Conventions

### API: one module per resource

1. Define the contract in `packages/contracts/src/<module>.ts` and add it to `exports` in its `package.json` (`"./<module>": "./src/<module>.ts"`):
   - Zod schemas for the body, params and query (`z.coerce` for query strings). Export the client input type with `z.input<...>`.
   - The response type in its wire format (dates as ISO strings).
2. Create `apps/api/src/modules/<module>/` with:
   - `<module>.service.ts`: business rules over Prisma. Throws `HttpError`s (`notFound(...)`) for domain failures.
   - `<module>.routes.ts`: an Express `Router` that parses input with `parse(schema, req.body)` and calls the service. A `to<Thing>()` mapper turns each Prisma row into the contract's response type, so the compiler holds the API to the contract. Handlers can be `async` without `try/catch`: Express 5 forwards rejected promises to the error handler.
3. Mount it in `apps/api/src/routes.ts` (`router.use('/things', createThingRouter({ prisma }))`).
4. Use REST status codes: `201` + `Location` on create, `204` on delete, `404` for unknown ids.
5. In the web app, add calls in `features/<feature>/api.ts` on top of `http()` from `src/lib/http.ts`, typed with `import type` from the contract. Renaming a field in the contract breaks both typechecks until API and web are updated.

`@template/contracts` ships TypeScript source with no build step. Vite and Jest compile it in place, and tsdown bundles it into `apps/api/dist` (`deps.alwaysBundle`), because Node does not strip types inside `node_modules`. Its tests use `node:test` and run with `pnpm test:root`.

### Errors

- Every error response is an [RFC 9457](https://www.rfc-editor.org/rfc/rfc9457) problem document (`application/problem+json`): `{ type, title, status, detail, code, fields? }`.
- Codes come from `ErrorCode` in `@template/contracts/errors`; in the web app, ESLint rejects hand-typed code strings. Domain errors are `HttpError`s from `apps/api/src/errors.ts`: `VALIDATION_FAILED` (400, with `fields` holding per-field messages from Zod), `NOT_FOUND` (404), `CONFLICT` (409). Body-parser errors keep their status (`PAYLOAD_TOO_LARGE`, `BAD_REQUEST`). Unknown routes answer `404 NOT_FOUND`.
- Anything else is logged with the request id and, in production, returned as `500 Internal server error`.
- In the web app, the HTTP client logs every failed request and throws `ApiError` (with `code` and `fields`). Components render the error state. Render errors are caught by `ErrorBoundary`.

### Logging (no `console.*`)

- `no-console` is an ESLint error everywhere. The single exception is the default sink of `apps/web/src/lib/logger.ts`.
- API: JSON logs (pretty-printed in development) with a `requestId` on every line of a request. The id comes from the `x-request-id` header when present and is echoed back in the response. Credentials (`authorization`, `cookie`, `password`, `token`, `secret`) are redacted, and request bodies are never logged. `LOG_LEVEL=debug` adds Prisma queries.
- Web: `logger.debug/info/warn/error(message, context)`. Plug Sentry or a remote endpoint once with `logger.setSink(...)`.

### Environment

- Each app has its own `.env` (the working directory of scripts, Vite and Prisma is the app folder). The `.env.example` files document every variable.
- The API validates its environment at boot (`src/env.ts`) and exits listing every invalid variable. Node loads `.env` natively (`--env-file-if-exists`); there is no `dotenv`.
- Web code reads configuration only through `src/lib/env.ts` (ESLint enforces it).
- Integration tests use `apps/api/.env.test` (committed; local database only). It overrides the shell environment, so tests can never hit the dev database.

### Commits

[Conventional Commits](https://www.conventionalcommits.org/), checked by commitlint. Allowed scopes: `api`, `web`, `db`, `config`, `deps`, `repo`. Example: `feat(api): add note archiving`. The pre-commit hook runs ESLint (with `--fix`) and Prettier on staged files.

### Tests

| Kind            | Where                                    | Notes                                                    |
| --------------- | ---------------------------------------- | -------------------------------------------------------- |
| API unit        | `apps/api/src/**/*.test.ts`              | Pure modules, services (mocked Prisma), error handler    |
| API integration | `apps/api/test/**/*.integration.test.ts` | supertest + real Postgres (`app_test`), tables truncated |
| Web             | `apps/web/src/**/*.test.{ts,tsx}`        | jsdom + Testing Library, `jest.mock` of feature `api.ts` |
| End to end      | `pnpm smoke`                             | Built API + `vite preview` proxy + Postgres              |

## Version pins

| Package                                          | Pinned to | Why                                                                         |
| ------------------------------------------------ | --------- | --------------------------------------------------------------------------- |
| `typescript`                                     | `~6.0`    | typescript-eslint supports `<6.1`; TypeScript 7 has no programmatic API yet |
| `prisma`, `@prisma/client`, `@prisma/adapter-pg` | `7.10.0`  | The `prisma` CLI `latest` tag is an 8.x release candidate                   |
| `tsdown`                                         | exact     | Still 0.x                                                                   |
| pnpm                                             | `^11.27`  | pnpm 12 is out; upgrade deliberately                                        |

## Troubleshooting

- **`nvm` refuses to switch versions** (`has a globalconfig and/or a prefix setting`): remove `prefix=` from `~/.npmrc`, or run `nvm use --delete-prefix 26`.
- **Port 5433 already in use**: set `POSTGRES_PORT` before `pnpm db:up` and update `DATABASE_URL` in `apps/api/.env` and `apps/api/.env.test`.
- **API tests run with `--experimental-vm-modules`**: this is intentional. Prisma 7's runtime loads an ES module dynamically, which Jest only supports with that flag. Tests themselves still run as CommonJS through SWC.
- **`pnpm install` fails with `ERR_PNPM_IGNORED_BUILDS`**: a new dependency has an install script. Decide whether it needs to run and add it to `allowBuilds` in `pnpm-workspace.yaml` (`true` or `false`).
- **Integration tests fail with a connection error**: start Postgres with `pnpm db:up`. The test database `app_test` is created the first time the container starts with an empty volume. If you reuse an old volume, create it with `docker compose exec postgres createdb -U postgres app_test`.
