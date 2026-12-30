---
paths:
  - 'apps/web/**'
---

# Web app (PWA)

React 19 + Vite, installable PWA, offline-first. The people using it work in the pasture, often with a weak connection, wet or dirty hands and strong sunlight, and many are not comfortable with technology. Every rule below follows from that.

## Copy (pt-BR)

- All visible text is pt-BR, plain language, short sentences. No technical words: not "sincronizar", "erro 500", "registro", "status", "inválido". Say what happened and what to do: "Não deu para enviar agora. Vamos tentar de novo quando tiver internet."
- Use the farm's words from the glossary in `AGENTS.md` (vaca, novilha, bezerro, prenhe, parto, desmame, brinco).
- Expected calving dates are always estimates: "por volta de 15 de dez.", grouped as "nos próximos dias", "nas próximas semanas", "mais para frente". Never an exact day.
- Show who registered each record ("registrado por Maria").
- Offline is normal, not an error. Stay quiet about syncing; only warn when something could not be sent.

## Screens

- **One question per screen.** Multi-step flows (adding an animal) ask one thing at a time, with a clear way back.
- **Large touch targets** (at least 48×48 CSS px) with space between them; primary action at the bottom, reachable with the thumb.
- **Real photos** of the animals identify them; ear tag numbers are secondary.
- Only offer actions that make sense for the animal's current state. The list of actions comes from `@family-herd/domain`, never from logic written in a component.
- High contrast, readable font sizes, no meaning carried by color alone.

## Records on the phone

Why: `docs/adr/0013-phone-store-and-replay.md`.

- Screens read and record only through `useHerd()`. They never import `src/phone/`, except for types.
- What the screens show is worked out from the last farm received and the queue. Never store it, and never change it by hand.
- Only `phone-store.ts` touches IndexedDB, with one method for each transaction, and only `api-client.ts` calls `fetch`.
- The queue is never deleted to solve a problem. Another tab may have changed the store, so each transaction checks what it depends on.
- `src/main.tsx` is the app of the family, and nothing of `src/mock/` or `src/demo/` enters it.
- Never load scripts from other places: the session is in the storage of the browser.

## Photos on the phone

Why: `docs/adr/0016-photos-on-the-phone.md`.

- Choose a photo only with `PhotoField`, inside a `FormScreen`: it reduces the photo, takes the place out of the file and makes the form wait.
- Lists show the small image (`cover.small`). Only a photo shown large reads the file, with `LargePhoto` or `usePhotoFile`. Why: a list of whole files may not fit in the memory of an iPhone.
- A photo may not be on this phone. `PhotoView.missing` says why, and the screen shows a frame of the same size, never a broken image.
- The photo of the farm (`isFarmCover`) has no record, so `herd.photos` does not have it. Whatever looks for photos that are gone, that wait or that can be removed must count it. Why: `docs/adr/0019-farm-cover.md`.
- Records never wait for photos: nothing of the files goes in `exchange.ts`.
- Whatever the records or a waiting photo need to write goes through `withRoom`, which makes room on a full phone. Never remove a photo that waits: no one else has it.
- The session never goes to the storage, which is another company.

## Accessibility

`eslint-plugin-jsx-a11y` (strict) runs in lint: labels on inputs, alt text on images, no click handlers on non-interactive elements. Prefer native elements (`<button>`, `<label>`, `<input>`) over ARIA. Why: screen readers and large-text settings are common among older users, and accessible markup is also what Testing Library queries rely on.

## Code

- Read environment variables only through `src/lib/env.ts`, which validates them once. `import.meta.env` anywhere else fails lint. Why: a missing or mistyped variable fails at startup with a clear message instead of an `undefined` deep in a screen.
- Use `ErrorCode` from `@family-herd/contracts/errors`; a hand-typed error code string fails lint. Why: the compiler catches it when the API renames a code.
- Request and response shapes come from `@family-herd/contracts` (Zod); do not redeclare them.
- Business rules (state, allowed actions, date estimates) come from `@family-herd/domain` so they work offline. The web app never imports from `apps/api`. **[ARCH-05]**
- Components stay small; the size limits apply. **[ARCH-08]**

## Tests

Testing Library with jsdom; query by role and visible pt-BR text. See `testing.md`. Coverage: 80% lines.

## Enforced by

`apps/web/eslint.config.ts` through `webConfig()` in `packages/eslint-config/architecture.js` (ARCH-05, env access, error code literals) and `react.js` (jsx-a11y strict); `base.js` (ARCH-08); `scripts/architecture.test.ts` (no dependency on `@family-herd/api`). Copy, touch targets and one question per screen are reviewed by people and by `architecture-reviewer`, not by lint.
