import { expect, test } from './test';

test('a name with a typo still finds the animal', async ({ page }) => {
  await page.goto('/');

  await page.getByRole('link', { name: 'Procurar por nome, brinco ou raça' }).click();
  await page.getByRole('textbox', { name: 'Procurar' }).fill('estrla');

  await expect(page.getByRole('button', { name: 'Você quis dizer Estrela?' })).toBeVisible();
  await expect(page.getByRole('listitem')).toHaveCount(2);
});

test('going back from a profile keeps the search as it was', async ({ page }) => {
  await page.goto('/search');
  await page.getByRole('textbox', { name: 'Procurar' }).fill('gir');
  await page.getByRole('link', { name: /Boneca/ }).click();
  await expect(page.getByRole('heading', { name: 'Boneca' })).toBeVisible();

  await page.goBack();

  await expect(page.getByRole('textbox', { name: 'Procurar' })).toHaveValue('gir');
  await expect(page.getByRole('link', { name: /Boneca/ })).toBeVisible();
});
