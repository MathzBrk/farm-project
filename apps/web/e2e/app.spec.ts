import { expect, test } from './test';

test('the app opens', async ({ page }) => {
  // Arrange
  const title = page.getByRole('heading', { name: 'Family Herd' });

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
  expect(day).toBe('2026-12-15');
});
