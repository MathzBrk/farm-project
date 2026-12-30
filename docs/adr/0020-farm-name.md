# ADR 0020: Anyone in the family changes the name of the farm, and the last change stays

- **Status:** Accepted
- **Date:** 2026-12-29

## Context

Only the access script could give a farm its name, when it was created. The family wants to change it in the app, also without internet.

## Decision

- **It is a sync operation, `renameFarm`** (ADR 0011). A name is only text, so it does not need the routes of its own that the photo of the farm has (ADR 0019).
- **The last change to reach the server stays**, by decision of the developer. The clock of the phone is not compared: a name typed first, on a phone that was without internet, can replace a newer one.
- **Who changed it is not recorded**, also by decision of the developer, as with the photo of the farm.
- **The `herd` module writes it**, because the operations run there, once each (ADR 0015). `access` still creates the farm and reads its name.

## Consequences

- The API has to be published before the app. An older API refuses the operation: the name before comes back, and a notice asks the person to write it again.
- Do not publish an older version of the app while phones may have a name to send: it does not know this operation in its queue.
- "Ajustes" counts a name that waits as one "anotação".
- A refused name shows a notice with the name that was typed, where the others have the animal.
