# ADR 0019: The photo of the farm is a file without a record

- **Status:** Accepted. [ADR 0020](0020-farm-name.md) does the same with the name of the farm, through the sync, so `herd` writes the name too.
- **Date:** 2026-12-29

## Context

The family can put a photo of its farm on the home screen. `farms.cover_photo_key` was there since the first migration, without a use. It holds one path, with no author, no date and nothing that says whether the file has arrived. The photos of animals have a record for that (ADR 0014), sent through the sync (ADR 0011).

## Decision

- **The existing column is enough.** No table and no migration. Who changed the photo is not recorded, by decision of the developer: it is a decoration, not a fact about the herd. It is an exception to "every record shows who registered it".
- **It goes through routes of its own, not through a sync operation.** An operation would point the farm to a file that may arrive days later, and the column cannot say so. The API writes it only after it has looked at the file, so the family never waits for a photo that is not there.
- **The `herd` module owns the column**, because it has the photo storage. `access` keeps the rest of `farms`. The pull has `farmCoverId`, next to the records of the herd.
- **Its key is `<farmId>/farm/<photoId>`**, and the one of an animal's photo is `<farmId>/<photoId>`. With the same format, the id of an animal's photo sent to these routes would replace or delete its file, which was already checked.
- **A new photo is a new file**, as in ADR 0014. The last one that the server confirms is the photo of the farm.
- **On the phone it is one more photo of ADR 0016**, with a mark. It is counted, sent and received with the others. One that waits takes the place of another that waits, and the one before stays on the screen until the new one arrives.
- **When it is sent, the phone writes the new id in its last farm received**, and gives that farm a new receipt. Only a pull did that before (ADR 0013). It writes what the server has just confirmed, and a pull that was already on its way is asked for again. Otherwise it would bring the old photo back until the next sync.
- **On a full phone it follows the rules of the covers of animals.** A received one never takes the place of the cover of an animal, nor the other way round. To save a record or a photo that waits, one already sent can be removed, after all the others.

Rejected: a `farm_photos` table with the author and the history, which nobody asked for; the button on the home screen, where an accidental tap changes the photo of everyone.

## Consequences

- The API has to be published before the app. With an older API the photo waits on the phone, and "Ajustes" says that it could not be sent.
- A photo that the server refuses for good leaves the phone, and the one before comes back. Only the log says it, as for animals.
- There is no way back to the picture of the app.
- Lint does not check that a query on `farms` is of the right farm, so the tests of these use cases have two farms.
- Known limit: if a phone sends a photo, loses the answer, and someone else changes the photo meanwhile, the second try of the first phone wins.
- Known limit: the server may finish a confirmation that the phone gave up waiting for. If the person chose another photo in the meantime, the older one can win for the whole family. ADR 0013 has the same limit for records.
- Known limit: if a newer photo of someone else arrives while the confirmation of ours is on its way back, this phone shows ours until the next sync.
- Known limit: a version of the app from before this one deletes a photo of the farm that waits, as it does not know the mark. Do not publish an older version again while phones may have one to send.
- Known limit: a photo that was replaced stays in the storage, as one of an animal that was deleted.
- Known limit: the two of ADR 0014 about an address that still works after the confirmation, and about two confirmations at the same moment, are also true here.
- Known limit: a client that used the id of an animal's photo for the farm would receive two addresses with that id. The files stay apart, and our app never uses an id twice.
