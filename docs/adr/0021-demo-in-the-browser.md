# ADR 0021: The demo runs only in the browser of the visitor

- **Status:** Accepted
- **Date:** 2026-12-30

## Context

People who see the project in a portfolio should be able to use the app without an invitation. The app of the family is in production, on free plans: its API shares 100,000 requests a day with everything else in the Cloudflare account, and its Neon project stops when the hours of the month end.

## Decision

- **An invented herd in the memory of the page**, with the screens of the app. It is a third build, `--mode demo` (`src/demo/main.tsx`), and reuses `SampleHerd` of the screen tests (ADR 0013). It has a herd of its own, so a change for visitors does not break the tests of the screens.
- **An address of its own**, `demo.cadernodocurral.com.br`. The browser keeps records by address, so the demo cannot read those of the family, even on the same phone. The build has no address of the API and no session.
- **A reload starts over**, and so does "Recomeçar". Nothing has to be cleaned. The dates count back from the day of the visit, so there is always a cow about to calve.
- **A bar on every screen says that it is a demonstration.** Sending is simulated.
- **No service worker**, so nobody installs the demo by mistake in the place of the app.
- **The photos are from Wikimedia Commons**, with author and license in `photo-sources.ts` and on the first screen. The people and animals are invented.

Rejected: a copy of the farm for each visitor on the server, which needs another database, bucket and API, a daily cleaning and limits against abuse; one farm for all the visitors, where each would see what strangers wrote and photographed.

## Consequences

- Visitors do not see the sync between two phones. A copy on the server can come later without changing this one.
- Whoever changes a screen changes the demo too, at the next version.
- What a visitor records is lost with a reload, on purpose.
