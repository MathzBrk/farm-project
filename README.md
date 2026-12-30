# Family Herd

A simple, offline-first mobile app for managing a small family cattle herd.

Family Herd replaces the paper notebook my family uses to keep track of our cows. It is built for the people who actually work on the farm every day, including people who are not comfortable with technology. That shapes every decision: large buttons, one question per screen, plain language, real photos of the animals, and no technical jargon anywhere.

The code, docs and commits are in English; the app's interface is in Brazilian Portuguese.

> **Status:** early development. The visual design and main flows have been prototyped and approved; the app itself is now being built.

---

## Why this exists

On a small farm, the herd's history lives in a notebook: when each cow was inseminated, which semen was used, whether she got pregnant, when she calved, and who the calf is. Notebooks get lost, get wet, and are hard to search when you need to know, standing in the pasture, which cows are due to calve soon.

The goal is an app that:

- Anyone in the family can use with no training.
- Works in the pasture, where the internet connection is weak or missing.
- Keeps the full life story of every animal, from birth to sale.
- Answers the everyday questions quickly ("who is about to calve?", "who still needs to be inseminated?").

## Features

### Herd and animal records

- **Animal list with photos.** Every animal is shown with a real photo, so the herd can be browsed visually instead of by ear tag number.
- **Photos without internet.** A photo taken in the pasture shows at once and reaches the family later, by itself. Tapping it opens it in full screen, to zoom in, make it the main photo or delete it. An animal without photos shows a drawing.
- **Animal profile.** Each animal has its own page with a large photo and tabs for its **breeding cycle**, **offspring**, **family** (mother, father, calves) and **history**.
- **Adding a new animal in four short steps:** photo (taken on the spot or picked from the gallery, or skipped), name and ear tag (optional, with duplicate tags blocked), sex and breed, and how it came to be here: born here, with the mother chosen by photo (or "I don't know") and the day, or already on the farm when the app started. Animals are born on the farm; the family does not buy them.

### Breeding cycle

- **Full life cycle of a heifer:** birth, weaning, insemination, pregnancy, calving, and back again. A cow can go through many inseminations, pregnancies and calves over her life.
- **Artificial insemination with the father's name.** Each insemination records the name of the semen's sire, picked from names already used or typed, so every calf's father is known.
- **Actions that follow the cow's current state.** The profile only shows what makes sense right now: an open cow shows "Inseminated" and "Already pregnant"; an inseminated cow shows "Got pregnant" or "Inseminated again"; a pregnant cow shows "Register calving" or "Lost the pregnancy"; a cow with a nursing calf shows "Weaned". The state is worked out from the recorded events, never set by hand.
- **Expected calving dates, always shown as an estimate.** Dates are shown as "around Dec 15" and grouped into "in the next few days", "in the next few weeks" and "later on", never as an exact day.
- **Bringing in the old notebook.** Past inseminations and calves can be recorded with their original dates, so the history doesn't start from zero.
- **Pregnancy losses and stillbirths.** A lost pregnancy makes the cow open again. A calf born dead is counted in the calving record and does not become an animal.

### Home screen and events

- **Home screen** with a photo of the farm, which anyone in the family can change, a search bar, and a single line telling who is expected to calve soon.
- **Events as photo tiles.** Common questions (who is pregnant, who is due soon, who was inseminated recently, and so on) appear as tiles with the animals' photos, each opening the matching list.

### Diary

- **Notes about the farm or one animal**, with the date they refer to and who wrote them.
- **Search the notes** by any word, with or without accents ("vacinacao" finds "Vacinação").

### Leaving the herd

- **"Sold or died"** on the animal's profile records the date and, for a sale, the price and buyer, or, for a death, the cause. The animal stays in the records (marked as gone) and can be found under the "Left the farm" filter. Mistakes can be undone.

### Shared family use

- **Every record shows who registered it**, so the family always knows who did what.
- **Anyone in the family can change the name and the photo of the farm**, in "Ajustes".
- **Works offline.** Everything is saved on the phone first and sent to the server when a connection is available. The app stays quiet about it: it only shows a small warning when something could not be sent.
- **No passwords.** Family members get a one-time access link, install the app on their phone, and stay signed in.
- **Ready for more farms.** The data is organized per farm from day one, so other farms could use the app in the future.

## Tech stack

| Layer      | Technology                                                                                                |
| ---------- | --------------------------------------------------------------------------------------------------------- |
| App        | Progressive Web App (PWA), installable on Android and iPhone, offline-first; needs iOS 16.4 or Chrome 111 |
| Backend    | Node.js with TypeScript                                                                                   |
| Database   | PostgreSQL, accessed directly with the [`pg`](https://node-postgres.com/) driver (no ORM)                 |
| Migrations | Plain SQL, forward-only, with [node-pg-migrate](https://salsita.github.io/node-pg-migrate/)               |
| Tests      | [Vitest](https://vitest.dev/)                                                                             |

## Local database

Postgres 18 runs in Docker Compose on host port **5442**, chosen so it does not clash with other local Postgres instances.

```sh
nvm use            # Node version from .nvmrc
pnpm install
pnpm env:init      # creates apps/api/.env and apps/web/.env from the examples
pnpm db:up         # starts Postgres and creates the app and app_test databases
pnpm db:migrate    # applies apps/api/migrations to the app database
```

- **Another port:** set `POSTGRES_PORT` before `pnpm db:up` and update `DATABASE_URL` in `apps/api/.env`.
- **Another test database:** set `TEST_DATABASE_URL` for integration tests, `pnpm smoke` and `pnpm e2e:phone`. It must still point at a database named `app_test`.
- **Old `apps/api/.env`:** files generated before the move to port 5442 still point at 5433. Delete the file and run `pnpm env:init` again.
- **New migration:** `pnpm --filter @family-herd/api db:migrate:create <name>` creates a SQL file in `apps/api/migrations`. Migrations are forward-only: there is no Down section, and a migration already on `main` is never edited. Write a new one instead.

## Photo storage

In development the API works without it: the photos just wait on the phone. In production it is required, and the API does not start without it. To turn it on, you need a Cloudflare account with R2:

1. Create the development bucket and its key, following [infra/README.md](infra/README.md).
2. Fill in the four `R2_*` variables in `apps/api/.env` and restart the API.

Tests never use the real storage: `pnpm e2e:phone` starts a small one of its own. Why it works this way: [ADR 0014](docs/adr/0014-photos-straight-to-r2.md) for the storage, [ADR 0016](docs/adr/0016-photos-on-the-phone.md) for the phone, and [ADR 0019](docs/adr/0019-farm-cover.md) for the photo of the farm.

## Setting up a phone

Farms and people are created by a script, on the computer that has the database. One command creates the farm, its people, and a link and a code for each person:

```sh
pnpm --filter @family-herd/api build
cd apps/api
pnpm run access setup-farm --name "Fazenda Boa Vista" --person "Maria" --person "João"
```

It creates everything or nothing, and stops if there is already a farm with this name. Keep the ids it prints: the commands below need them.

- **A new invitation:** `pnpm run access invite --farm <farm id> --person <person id>`.
- **One more person:** `pnpm run access add-person --farm <farm id> --name "Ana"`, then `invite` with the id it prints.
- **Only the farm, without people:** `pnpm run access create-farm --name "Fazenda Boa Vista"`.

Each link and code works once, for 7 days, and a new invitation cancels the one before. `APP_URL` in `apps/api/.env` is the address that the links start with.

- **Android:** open the link in Chrome, tap "Entrar", then install the app from the menu of the browser.
- **iPhone:** open the address of the app in Safari **without entering**, add it to the home screen, open it from there and type the **code**. The installed app does not see what was done in Safari.
- **A lost phone, or someone who left:** `pnpm run access end-access --farm <farm id> --person <person id>` closes all the phones of that person. Their records stay.

Installing and opening without internet need HTTPS. The only exception is `localhost`, on the computer itself.

To see the app with the herd of the design and no server: `pnpm --filter @family-herd/web dev --mode sample`. For the site of the visitors: `--mode demo`.

## Hosting

| Piece         | Where                                                    |
| ------------- | -------------------------------------------------------- |
| Web app (PWA) | Cloudflare Workers, static files only                    |
| API           | Cloudflare Workers, or any server with Node.js           |
| Database      | Neon (managed serverless PostgreSQL)                     |
| Photos        | Cloudflare R2 object storage, served through signed URLs |
| DNS           | Cloudflare                                               |
| CI/CD         | GitHub Actions                                           |

### Publishing a version

A push to `main` only runs the checks. To publish, put a version tag on a commit of `main` and send it:

```sh
git fetch origin main
git tag v1.0.0 origin/main
git push origin v1.0.0
```

The workflow `deploy.yml` runs all the checks of `ci.yml` on that commit, applies the new migrations, publishes the API and then the web app, in this order. A step that fails stops the ones after it. The demo is published on its own, after the checks. A tag on a commit that is not on `main` is refused. Until the variable `VITE_API_URL` exists, the workflow does nothing, so create it last (step 5 of the web app).

Use a new number each time (`v1.0.1`, `v1.1.0`); other formats publish nothing. The first version needs the steps below.

### Web app

For each version, the job `web` builds the web app and sends it to Cloudflare, after the API. Why Workers and not Pages: [ADR 0017](docs/adr/0017-web-on-workers-static-assets.md).

1. Add `cadernodocurral.com.br` to the Cloudflare account, and in Registro.br change its DNS servers to the two that Cloudflare shows. Wait until Cloudflare lists the domain as active: before that, the deploy fails. The address of the app, `app.cadernodocurral.com.br`, is in `apps/web/wrangler.jsonc`, and the deploy creates its DNS record.
2. In the Cloudflare panel, create an API token with the permission **Edit Cloudflare Workers**.
3. In GitHub, under **Settings → Secrets and variables → Actions**, create the secrets `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN`.
4. Give the app's address (`https://app.cadernodocurral.com.br`) to the API, in `CORS_ORIGINS` and `APP_URL`. The production photo bucket already uses it ([infra/README.md](infra/README.md)).
5. With the API running and its secret `DATABASE_URL` in GitHub (step 7 of the API), create the variable `VITE_API_URL` in the same GitHub page, in the **Variables** tab: the origin of the API, `https://api.cadernodocurral.com.br`. It turns on the deploy of both the API and the web app. Nothing is published at that moment: the next version does it. The address is written into the build, so changing it also needs a new version.

**Do not change the address of the app after someone installs it.** The browser keeps the records by address: with a new one, each person installs and enters again, and what was not sent yet stays behind.

`pnpm deploy:web` is what CI runs. Do not run it with a local `.env`, which would publish an app that looks for the API in the wrong place.

### API

The API runs on Cloudflare Workers, through `apps/api/src/worker.ts`. `src/main.ts` is the same API for a server, and what `pnpm dev` runs. Why, and how to move to a server: [ADR 0018](docs/adr/0018-api-on-workers.md). The first time, it is published by hand, from `apps/api`:

1. Sign in with `pnpm exec wrangler login`.
2. In Neon, create the project in **AWS South America (São Paulo)**. The region cannot be changed later, and `placement` in `apps/api/wrangler.jsonc` has to name the same one. Copy the connection string **without** connection pooling, and apply the migrations: `DATABASE_URL='<string>' pnpm db:migrate`.
3. Create the connection of the Worker, and put the id it prints in `apps/api/wrangler.jsonc`. Without `--caching-disabled`, the phones would receive old records:

   ```sh
   pnpm exec wrangler hyperdrive create family-herd --caching-disabled --connection-string='<string>'
   ```

4. The domain has to be active in Cloudflare (step 1 of the web app). The deploy creates the address of the API, `api.cadernodocurral.com.br`.
5. Write the four `R2_*` variables ([infra/README.md](infra/README.md)) in a file outside the repository, and publish: `pnpm run deploy --secrets-file <file>`. The next deploys do not need the file.
6. Check that `https://api.cadernodocurral.com.br/readyz` answers `ready`. It answers only to the web app at `https://app.cadernodocurral.com.br`, so that address has to exist too. Then send 50 records at once and look at the CPU time in the Cloudflare panel: the free plan allows 10 ms for each request.

7. In GitHub, in the same page as the Cloudflare secrets, create the secret `DATABASE_URL` with the connection string of step 2, the one **without** connection pooling.

From then on, the job `api` does it for each version: it applies the new migrations and then publishes the API. If a migration fails, nothing is published.

For some moments the old version of the API runs on the new tables, so a migration must work with both. To remove or rename a column, first publish a version whose API does not use it, and remove it in a later version.

The access script also runs on your computer, with the `DATABASE_URL` of production and `APP_URL=https://app.cadernodocurral.com.br`.

### Demo

`https://demo.cadernodocurral.com.br` is for visitors: the same screens with an invented herd, in the memory of the browser, without the API, the database or the photo bucket. Why: [ADR 0021](docs/adr/0021-demo-in-the-browser.md). The job `demo` publishes it for each version, with the same Cloudflare secrets, and the first deploy creates its address (`apps/web/wrangler.demo.jsonc`). The authors and licenses of its photos are in `apps/web/src/demo/photo-sources.ts`, and on its first screen.

## Roadmap

Milestones and what each one delivers are in [docs/ROADMAP.md](docs/ROADMAP.md).

- [x] Visual direction and main flows prototyped and approved
- [x] Data model in PostgreSQL
- [x] API and offline sync
- [x] PWA with the approved screens, installable and working without internet
- [x] Photos taken in the app
- [ ] First version in use on the farm
- [ ] Demo farm for visitors to try the app
- [ ] Sign-up for other farms
