# ADR 0013: The phone keeps the last farm and a queue

- **Status:** Accepted. [ADR 0016](0016-photos-on-the-phone.md) adds the photos to the store, and [ADR 0019](0019-farm-cover.md) a second moment that writes in the last farm received.
- **Date:** 2026-12-28

## Context

The app has to open, show and record without internet, and send later (ADR 0011). Something on the phone has to hold the records, and the screens have to show at once what was just recorded, although the server may still refuse it.

## Decision

- **The phone stores two things:** the last farm received, as it came, and the queue of operations not yet confirmed. What the screens show is never stored. It is worked out each time: `herd on the screen = replay(last farm, queue)`.
- **`replay` uses the same functions of `packages/domain`** as the forms and the server. It leaves out a record that the farm already has, and one that is no longer possible because someone else changed the animal. The server decides about it, and a notice explains.
- **IndexedDB through `idb`**, with one method for each transaction (`apps/web/src/phone/phone-store.ts`). There is no table for each kind of record: a family herd fits in memory. Dexie, SQLite in WebAssembly and `localStorage` were rejected: queries we do not need, too heavy, and no transactions.
- **"Salvo" appears only after the disk confirmed it.** All the operations of a save are written, or none.
- **An accepted record stays in the queue until a farm that has it arrives.** It would otherwise disappear from the screen between the push and the pull.
- **Two tabs share the store, and only one sends at a time** (`navigator.locks`), so an old edit does not arrive after a newer one. Each transaction checks what the other tab may have done. A farm asked for before another one arrived is dropped and asked for again.
- **The queue belongs to one person.** Someone else cannot enter while something waits. Once nothing waits, entering clears the data of the person before.
- **The queue is never deleted because the app changed.** A stored farm that a new version cannot read is received again.
- **The service worker keeps only the files of the app.** It never answers for `/api`. The app looks for a new version each time it returns to the screen. The new version waits until the app is closed, because a reload would lose a form being filled in.
- **Two builds** ([ADR 0021](0021-demo-in-the-browser.md) adds a third)**.** The one of the family (`src/main.tsx`) uses the phone and the API. `--mode sample` (`src/mock/main.tsx`) has the herd of the design in memory, for the tests of the screens.

## Consequences

- There is no conflict screen. The last one to reach the server wins, and only what was refused is shown, in Settings.
- Every change reads the whole store and works out the herd again. It is instant for hundreds of animals, and has to be measured before thousands.
- A change in the shape of an operation has to accept the queues already on the phones: an old one may arrive weeks later.
- Whoever enters after another person does not see the notices that person had not read.
- Known limit, removed by ADR 0015: a request that the phone gave up on (it waits a limited time) may still reach the server later. If the person changed the same thing again in the meantime, the old change wins. As in ADR 0011, only a table of processed operation ids would solve it.
- The iPhone may erase the data of a page that is not used for weeks. The app asks the browser to keep it, and everything already sent comes back with a pull. It has to be checked on a real, installed iPhone.
- Installing and opening offline need HTTPS, or `localhost`.
