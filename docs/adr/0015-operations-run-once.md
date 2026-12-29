# 15. Each operation runs once

- Status: Accepted. Removes the known limits of ADR 0011 and ADR 0013 about lost answers and late requests.
- Date: 2026-12-29

## Context

The phone gives each operation an id before the first send, and sends it again until it has an answer (ADR 0011). The server did not remember the id. Creating a record was safe, because the id of the record is recognized. The rest ran again: an old edit could replace the correction of someone else, an undone exit could come back, the ear tag warnings were lost, and an exit already saved could be refused as an error. On the farm's connection answers do get lost, and nobody was told what changed.

ADR 0011 left a table of processed ids for later because of its cost. The cost turned out to be one table and one function, with no change on the phone.

## Decision

- **An operation runs once per farm, and every repeat gets the first answer.** `processed_operations` keeps the outcome of each one, by `(farm_id, id)`.
- **The outcome is saved in the transaction of the operation**, so what happened and what was answered never disagree. An unexpected failure saves nothing, and the next attempt runs it.
- **Two copies at once:** an advisory lock on the farm and the operation id makes the second wait and get the same answer. It is the first lock of the transaction, before the animal's. In this order it cannot cause a deadlock, because whoever holds an animal never waits for an operation.
- **A refusal is kept too.** Otherwise a late copy could be accepted after the person was told that it failed. The exception is an operation that does not match the contract: it is refused before it runs, by the same check each time, and is not kept.
- **`outcome` is `jsonb`.** It is written and returned whole, and no rule looks inside. It holds codes and animal ids, never the content of a record.
- **The rows are kept forever.** A queue can arrive weeks later, and one family creates few rows.
- The checks by the id of the record stay. They recognize what was saved before this table existed.

Rejected:

- An `Idempotency-Key` for each request: after a partial answer, the phone sends a different batch.
- A version on each record: it finds any old edit, but replaces "last write wins" and needs a conflict screen.
- The transaction in the sync module: it runs no SQL, and `updateAnimal` has to repeat its whole transaction.
- Only the primary key, without the lock: the second copy would fail with a 500 instead of getting the answer.

## Consequences

- Each operation costs three more small queries.
- An operation refused once is refused forever, even if the reason is gone. The person records it again, which makes a new operation.
- The shape of `outcome` accepts additive changes only, like the contract: old rows are still read.
- An edit made offline and sent late **for the first time** still replaces a newer one. It is not a repeat, and "last write wins" stays.
- Not covered: a sign-in whose answer was lost, and an operation that always fails and holds the queue behind it.
- When other farms can sign up (M6), look again at how long the rows are kept.
