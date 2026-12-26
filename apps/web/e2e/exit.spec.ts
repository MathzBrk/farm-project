import { expect, test } from './test';

test('a sold animal shows in "Saíram"', async ({ page }) => {
  await page.goto('/animals');
  await page.getByRole('link', { name: /Boneca/ }).click();
  await page.getByRole('link', { name: 'Vendeu ou morreu' }).click();
  await page.getByRole('radio', { name: 'Vendeu' }).check();
  await page.getByLabel('Por quanto?').fill('4800');
  await page.getByRole('button', { name: 'Salvar' }).click();
  await page.getByRole('link', { name: 'Animais' }).click();

  await page.getByRole('button', { name: 'Saíram' }).click();

  await expect(page.getByRole('link', { name: /Boneca.*Vendida/ })).toBeVisible();
});

test('undoing an exit brings the animal back', async ({ page }) => {
  await page.goto('/animals?filter=left');
  await page.getByRole('link', { name: /Malhada/ }).click();

  await page.getByRole('button', { name: 'Foi engano? Desfazer' }).click();

  await expect(page.getByText('Pronto, voltou para o rebanho')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Vendeu ou morreu' })).toBeVisible();
});
