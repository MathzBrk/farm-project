---
name: check-screens
description: Open the web app in a real browser at phone size, use a screen, take screenshots and compare them with the approved design. Use after building or changing a screen in apps/web, and before saying it is done.
---

Unit tests do not draw the screen. This check finds what they miss: cut buttons, covered text, wrong spacing, a flow that does not make sense on a phone.

## 1. Start the app

```sh
pnpm --filter @family-herd/web dev --mode sample
```

It answers on `http://localhost:5173`. Run it in the background and stop it at the end. The data is a sample in memory: reloading starts it over.

## 2. Open it as a phone, in both browsers

Run from `apps/web`, once with `chromium` (Android) and once with `webkit` (iPhone):

```sh
pnpm exec playwright cli -s=chromium open http://localhost:5173/ --browser=chromium --mobile
pnpm exec playwright cli -s=chromium resize 390 844
```

If the browser is missing: `pnpm exec playwright install chromium webkit`. If WebKit asks for system libraries, the developer runs `sudo pnpm exec playwright install-deps webkit`; until then, say that the iPhone was not checked.

## 3. Use the screen

```sh
pnpm exec playwright cli -s=chromium snapshot                                  # the page as text, with a ref for each element
pnpm exec playwright cli -s=chromium click "getByRole('button', { name: 'Salvar' })"
pnpm exec playwright cli -s=chromium screenshot --filename=/tmp/home.png       # outside the repository
pnpm exec playwright cli -s=chromium console                                   # errors in the page
```

Go through the screen as the person would: the main path, a missing answer, an empty list, the back button. Then look at each screenshot.

## 4. Compare with the design

The design is the canvas linked at the top of the feature's spec. For each screen, check:

- the same content, in the same order, with the same words;
- colors, sizes, spacing, corners and photos;
- buttons of at least 48 × 48 px, with nothing cut off or covered, also at the end of a long page;
- the same result in the two browsers.

## 5. Report

List each screen with "same as the design" or each difference. A difference is either in the spec, or fixed. Close the browsers (`playwright cli close-all`) and stop the app.
