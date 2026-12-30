import { expect, test } from './test';

test('the app opens with its name', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByRole('heading', { name: /Rosana/ })).toBeVisible();
  await expect(page).toHaveTitle('Caderno do Curral');
});

test('the app lives on the fixed day of the tests', async ({ page }) => {
  await page.goto('/');

  const day = await page.evaluate(() => new Date().toISOString().slice(0, 10));

  expect(day).toBe('2026-12-14');
});

test('the app asks nothing from another site', async ({ page, baseURL }) => {
  const others: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).origin !== baseURL) others.push(request.url());
  });

  await page.goto('/');
  const fonts = await page.evaluate(
    `document.fonts.load('16px "Geist Variable"').then((loaded) => loaded.length)`,
  );

  expect(fonts).toBeGreaterThan(0);
  expect(others).toEqual([]);
});
