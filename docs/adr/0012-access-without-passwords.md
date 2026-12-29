# ADR 0012: Access without passwords

- **Status:** Accepted
- **Date:** 2026-12-28

## Context

Three people of one family use the app, each on their own phone, and some are not comfortable with technology. A password would be forgotten, and the way to recover it needs an e-mail that not everyone reads. Farms and people are few and are created by the developer.

## Decision

- **An invitation instead of a password.** The developer runs a script (`apps/api/src/access-cli.ts`) that creates the farm, its people, and for each person one link and one short code. Each works once, for 7 days. A new invitation cancels the ones before it.
- **The link needs a tap.** `/entrar#<token>` shows one button. Opening the address does not use the link, so the preview of a message app cannot spend it. What follows the `#` never reaches a server log, and leaves the address bar as soon as the app reads it.
- **The code exists because of the iPhone.** An installed app there does not share data with Safari, where links open: the person installs first, then types the code. It leaves out letters and numbers that look alike.
- **One session per phone, without an end date.** The phone sends it as `Authorization: Bearer`. It ends when the developer runs `end-access`, which closes every phone of that person on that farm. The membership stays, because it is the author of old records.
- **The database keeps only hashes** of links, codes and session tokens.
- **Wrong attempts are limited**: 10 every 15 minutes for each address on a server; ADR 0018 has the limit on Workers. The API trusts one proxy (such as Caddy) to tell the address of the phone; without that, everyone would share one limit.
- The author and the farm of a record come from the session, never from the request.

## Consequences

- Who loses their phone needs the developer. That is acceptable for one family, and not for the sign-up of other farms (M6).
- The token is in the storage of the browser, so a script of someone else in the page could read it. The app must never load scripts from other places.
- When a session ends, the phone keeps showing what it has and keeps recording. Nothing new arrives, and nothing is sent, until a new invitation is used (ADR 0013).
