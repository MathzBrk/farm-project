# 14. Photo files go straight from the phone to R2

- Status: Accepted
- Date: 2026-12-28

## Context

A photo has a record, sent through the sync (ADR 0011), and a file, which is far larger than any record. The API runs on a small server, the farm's connection is slow, and the files must not be public. The buckets also have to be created the same way twice, for development and for production.

## Decision

- **The file never passes through the API.** The phone asks for a signed address, sends the file with `PUT` straight to Cloudflare R2, and tells the API that it finished. To show a photo, it asks for signed addresses to read. The buckets have no public address.
- An address to upload lasts 10 minutes and works for one photo and one content type. An address to read lasts 1 hour; the phone keeps the image, not the address.
- **A photo counts as uploaded only after the API looks at the file.** A signed `PUT` cannot set a maximum size, so the API checks size (5 MB) and type at the confirmation, and deletes a refused file.
- **A confirmed file is never replaced.** Otherwise a new file would escape the checks. A different picture is a new photo.
- `PhotoStorage` is a port and `R2PhotoStorage` its only adapter. It uses the AWS SDK because R2 speaks the S3 protocol; nothing goes through Amazon.
- **The buckets are described with Terraform**, in `infra/`: one folder and one state for each environment, so a command in one cannot change the other. CI only checks the files; the developer applies them.
- The API key is created by hand and limited to one bucket. Terraform would write its secret in the state.

Rejected: sending through the API, which spends the server's bandwidth and memory on every photo; a Cloudflare Worker, one more service with its own sign-in; a signed `POST` form, which could limit the size but R2 does not support.

## Consequences

- The API runs without R2, and the sync does not depend on it: with R2 down, only the photo files wait. In production the API refuses to start without the settings, so that they are not forgotten.
- Three defaults of the SDK are unsafe here and are changed in the adapter, each with a test: the content type is not signed, a checksum of an empty file is, and a request without an answer waits forever.
- The browser needs a CORS rule with the app's address. A new address means applying Terraform again.
- An expired address fails without CORS headers, so the phone sees a network failure. It asks for a new address and tries again.
- Known limit: until its 10 minutes end, an upload address still works after the confirmation. Only a signed-in member receives one.
- Known limit: if a refused file is replaced by a good one, and confirmed, in the instant before the API deletes it, the good file is deleted and the photo stays marked as uploaded. It takes two confirmations of the same photo at the same moment, so the phone must send one at a time.
- Known limit: a file that is never confirmed, or whose photo was undone, stays in the bucket.
- The Terraform state lives on the developer's computer. If it is lost, the buckets are imported again; see `infra/README.md`.
