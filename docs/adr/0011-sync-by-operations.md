# 11. Sync by operations, with a full pull

- Status: Accepted. ADR 0015 makes each operation run once, which removes three of the known limits below.
- Date: 2026-12-26

## Context

The app is offline-first: the phone saves first and sends later. Several family members record at the same time, often without a connection, and some answers get lost on the way. The API and the PWA are built in parallel, so the format they exchange has to be settled before either of them.

## Decision

- **The PWA writes only through `POST /api/sync/push`.** It sends operations (`registerCalving`, `voidRecord`), not table rows and not one HTTP request per record. One operation is one use case and one transaction, so a calving and its calves are saved together or not at all.
- The outbox is a store on the phone. The server has no `events` table: the event tables (`inseminations`, `calvings`, …) already are the events.
- Operations are applied one at a time, in order. Each gets its own result, `applied` or `rejected`, so one bad operation does not hold back the queue. An unexpected failure stops the batch: the answer has the results of the operations before it, and the phone keeps the others and sends them again. It is a 500 only when the first operation fails. A 500 later in the batch would lose the warnings of what was already saved, because a retry does not validate it again.
- **`GET /api/sync/pull` returns the whole farm**, without the undone records. A record missing from the answer no longer exists, unless it is still waiting in the phone's outbox: after a pull, the phone applies its pending operations again on top of the answer.
- **Last write wins**, and "last" is the last to reach the server. An edit never brings back an undone record.
- Sending again is safe:
  - A `register…` operation whose record already exists is `applied`, without validating it again.
  - An exit has no record id, so it is recognized by its `registeredAt`. The same instant is the same exit, sent again: `applied`. Another instant is a second exit: `ALREADY_RECORDED`.
  - Undoing what is already undone is `applied` and changes nothing. `undoExit` says which exit it is about with `exitRegisteredAt`, so a late undo leaves a newer exit alone. The field is optional only for older apps; without it, the exit on the animal is undone.
- An ear tag already in use does not refuse the operation: the record is saved without the new tag, with a warning.
- The schemas live in `@family-herd/contracts/sync`. Anything the database cannot store is refused there: as a 500, the phone would send it again forever.
- The API has three modules: `access`, `herd` (animals, photos, breeding cycle and notes) and `sync`, which owns no business table.

## Consequences

- Phone clocks do not decide who wins, so a wrong clock does not lose an edit. They only order events of the same day. An edit made offline and sent late does overwrite a newer one.
- Known limit, removed by ADR 0015: if an answer is lost and someone else edits before the retry, the retried edit wins. A table of processed operation ids would solve it; it is not worth its cost yet.
- Known limit, removed by ADR 0015: an undone exit leaves no trace, so an exit sent again after someone undid it comes back. The other `register…` operations find the undone record and change nothing.
- Known limit, removed by ADR 0015: when the whole answer of a push is lost, its ear tag warnings are lost too, because a retry does not validate again. The record stays saved without the tag.
- The full pull needs no change tracking, which matters because undoing, exits and covers change existing rows. It costs more data as the farm grows. Move to a cursor when a pull gets slow on the farm's connection.
- Routes outside the sync are only for what cannot wait in a queue: access, photo upload and the diary search.
- The contracts accept additive changes only. An older app reads an unknown rejection code as `INVALID_OPERATION` and ignores unknown warnings.
