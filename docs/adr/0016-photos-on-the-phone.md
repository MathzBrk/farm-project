# ADR 0016: The phone keeps photos in two sizes, and sends them after the records

- **Status:** Accepted. [ADR 0019](0019-farm-cover.md) adds the photo of the farm.
- **Date:** 2026-12-29

## Context

ADR 0014 says how a photo file travels. This one says what the phone does with it. A photo is taken in the pasture without internet, and until it is sent no other copy may exist. Files are far larger than records, the phone may be full, and the lists show one photo for each animal.

## Decision

- **A photo is reduced when it is chosen**, not when it is saved: a file that does not open is known at once, and the form waits. It becomes a JPEG of at most 1600 px on the longest side. A small one is also written again, because the camera writes in the file where it was taken.
- **Each phone keeps two sizes:** the file, and a copy of at most 480 px that it makes itself. Only the file travels. An open image takes memory by its pixels: 60 animals at 1600 px would take around 450 MB, and at 480 px around 40 MB. The lists use the copy; the profile and the full screen, the file.
- **The records and their photos are written in one transaction**, in the store of ADR 0013. Three new stores keep the state and size of each photo, the copies and the files, so a file is read only when it is needed.
- **The store keeps bytes (`ArrayBuffer`), not `Blob`s.** Safari has had failures storing or reading a `Blob` in IndexedDB: WebKit [188438](https://bugs.webkit.org/show_bug.cgi?id=188438), [268037](https://bugs.webkit.org/show_bug.cgi?id=268037) and [292142](https://bugs.webkit.org/show_bug.cgi?id=292142). All are marked as fixed, but the first still receives reports. We did not reproduce them.
- **An `<img>` opens the photo, not `createImageBitmap`,** which in Safari ignored that a photo was taken sideways: WebKit [231063](https://bugs.webkit.org/show_bug.cgi?id=231063) and [242137](https://bugs.webkit.org/show_bug.cgi?id=242137). Both are closed as fixed; an `<img>` does not depend on it.
- **Photos have a sync of their own**, which starts after the one of the records and has another lock between tabs. A slow photo holds no record. It sends what waits, one at a time and the oldest first, and then receives.
- **A phone receives by itself only the covers**, and all the photos of the animal opened last. Until a cover arrives, the latest photo that can be seen takes its place.
- **The full screen is loaded apart**, as soon as the app starts, with `react-zoom-pan-pinch`, which zooms with two fingers. Two taps are handled by our code: with real taps in the browsers of the tests, the zoom of the library stopped halfway or did not start.
- **Records go before photos when the phone is full.** The write is tried once more after removing photos that the server also has: first those that are not covers, then covers. A photo that waits is never removed. A received cover only takes the place of photos that are not covers, or of the cover before it of the same animal, in one transaction: if it does not fit even so, the one before stays; any other received photo takes the place of none. What did not fit or open is not received again until the app opens again, someone else enters, or the person opens the animal or taps "Enviar agora", which only shows while something waits to be sent. If a new photo still does not fit, nothing is saved and the form offers to save without it, unless the photo is all there is to save.
- **A file that the server refuses for good is deleted for the whole family**, as if someone had tapped "Apagar foto". Otherwise the others would wait for it for ever.

Rejected: a small version on the server, which needs changes in the API and a second file to send; a setting for Wi-Fi only, one more question for the family.

## Consequences

- Nothing is sent while the app is closed. Until a photo is sent, losing the phone loses the photo.
- Settings counts photos apart from records, and nobody else can enter while one waits.
- A photo removed to make room comes back when it is needed and there is internet. Without internet, the history shows a frame in its place.
- Known limit: a refused file may be the only copy, and only the log says it. It should not happen, because the app makes every file that it sends.
- Known limit: two failures of the storage in a row stop the round, as it is probably down. If they are the fault of those two photos, the ones after them wait too.
- Known limit: a browser may not give the space back at once after a removal. Then the second try fails too, and nothing is saved. The photos removed to make room come back later.
- To check on real phones: photos of the iPhone gallery (HEIC), the largest photo of the oldest phone, the zoom with two fingers, and a phone that is almost full.
