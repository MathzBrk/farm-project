# 17. The web app runs on Cloudflare Workers, static files only

- Status: Accepted
- Date: 2026-12-29

## Context

The plan was Cloudflare Pages. Before anything was created there, we checked the documentation: for new projects Cloudflare [recommends Workers](https://developers.cloudflare.com/workers/best-practices/workers-best-practices/). Pages still works, but new features go to Workers. The web app is only files; the API runs elsewhere.

## Decision

- **Workers Static Assets, without Worker code.** `apps/web/wrangler.jsonc` points to the build and opens `index.html` for the addresses of the screens.
- **CI publishes when the developer pushes a version tag, after every check passes.** The tag must point to a commit of `main`. The developer chooses when the family gets a change, and can merge several before that. The deploy is a workflow of its own (`deploy.yml`) that calls the checks (`ci.yml`), so the checks know nothing about production. Cloudflare does not build the app, so the build uses the same Node, pnpm and lockfile as the checks.
- **The deploy is skipped until the variable `VITE_API_URL` exists.** The app cannot work without the address of the API, so the variable also says that production is ready.
- `wrangler` is a development dependency, so the lockfile fixes its version.

Rejected: Pages, which would mean a migration later; Workers Builds, Cloudflare's own CI, which would publish without waiting for our checks; publishing on every push to `main`, which leaves no choice of when; a production branch, one more branch to keep up to date, and which does not name the version.

## Consequences

- The domain's DNS has to be in Cloudflare, which was already the plan.
- The address of the app is part of where the phone keeps the records. Changing it after the family starts makes everyone install and enter again.
- An address that does not exist answers with the app, not with an error: the app shows its own "not found" screen.
- The default cache header asks the browser to check every file again, so a new `sw.js` is found without extra settings.
