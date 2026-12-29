# 18. The API runs on Cloudflare Workers, and can still run on a server

- Status: Accepted
- Date: 2026-12-29

## Context

The plan was a VPS with Docker Compose and Caddy, paid for 24 months in advance and maintained by one developer. The web app is already on Workers (ADR 0017). Express runs on Workers, and their free plan is enough to start. The developer may still move to a VPS later.

Two things of a server do not work there. A connection belongs to the request that opened it: with one pool for all, the next request hangs. And there may be many copies of the API at once, so nothing can be counted in memory.

## Decision

- **Workers, starting on the free plan.** It allows 10 ms of CPU for each request. If a batch of the sync needs more, move to the paid plan, which only needs a new deploy.
- **The entry file chooses where the app runs** (the Strategy pattern). Routes, use cases and SQL do not know. Both entries are tested.

  |                    | `main.ts`: a server, `pnpm dev`, most tests | `worker.ts`: Cloudflare Workers                       |
  | ------------------ | ------------------------------------------- | ----------------------------------------------------- |
  | Database           | `Database`: one pool for the process        | `RequestDatabase`: one `Database` for each request    |
  | Sign-in attempts   | In memory: 10 wrong ones in 15 minutes      | Counter of Cloudflare: 10 in 1 minute, right or wrong |
  | Address of a phone | `X-Forwarded-For`, written by one proxy     | `cf-connecting-ip`, written by Cloudflare             |

- **Hyperdrive between the Worker and Neon**, with its cache off. It keeps the real connections open, so one `Database` for each request is cheap. Its cache would give a phone records up to a minute old, and accept a session that has just ended.
- **The Worker runs in the region of the database**, São Paulo, and not near the phone. A push of 50 operations runs about 350 statements one after the other, and each one travels to the database.
- **Migrations and the access script run outside the Worker**, straight against Neon. For each version (ADR 0017), CI applies the migrations before it publishes the API: an endpoint that does it would let the internet change the tables.

Rejected: `@neondatabase/serverless`, a second driver only for this host; a table to count sign-in attempts, when the counter of Cloudflare is enough against a code with 31^8 combinations.

## Consequences

- To move to a server, publish `main.ts` instead of `worker.ts`, with `DATABASE_URL` pointing to Neon, behind one proxy. Nothing else in the code changes. The address of the API is a domain of ours, so the phones do not notice.
- The limit of attempts is approximate, and each Cloudflare location counts on its own.
- `wrangler dev` runs the Worker in the tests, but Hyperdrive and the CPU limit exist only on Cloudflare: measure a push of 50 operations there before the family uses the app.
- `wrangler.jsonc` replaces `pino` by its Node version, because Wrangler picks the one for browsers.
