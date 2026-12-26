import { test as base } from '@playwright/test';

/** Every test runs on this day, so the sample herd is always the same. */
const TODAY = '2026-12-15T12:00:00.000Z';

export const test = base.extend({
  page: async ({ page }, provide) => {
    await page.clock.setFixedTime(TODAY);
    await provide(page);
  },
});

export { expect } from '@playwright/test';
