import { expect, test } from './test';

test('the app opens', async ({ page }) => {
  // Arrange
  const title = page.getByRole('heading', { name: 'Roça' });

  // Act
  await page.goto('/');

  // Assert
  await expect(title).toBeVisible();
});

test('the app lives on the fixed day of the tests', async ({ page }) => {
  // Arrange
  await page.goto('/');

  // Act
  const day = await page.evaluate(() => new Date().toISOString().slice(0, 10));

  // Assert
  expect(day).toBe('2026-12-14');
});

test('the page has the name of the app', async ({ page }) => {
  // Arrange
  const name = 'Roça';

  // Act
  await page.goto('/');

  // Assert
  await expect(page).toHaveTitle(name);
});

test('the app asks nothing from another site', async ({ page, baseURL }) => {
  // Arrange
  const others: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).origin !== baseURL) others.push(request.url());
  });

  // Act
  await page.goto('/');
  const fonts = await page.evaluate(
    `document.fonts.load('16px "Geist Variable"').then((loaded) => loaded.length)`,
  );

  // Assert
  expect(fonts).toBeGreaterThan(0);
  expect(others).toEqual([]);
});
