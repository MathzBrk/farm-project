import { expect, test } from './test';

test('the farm gets a new photo in "Ajustes"', async ({ page }) => {
  await page.goto('/settings');

  await page.getByRole('link', { name: 'Trocar foto da fazenda' }).click();
  await page.getByLabel('Da galeria').setInputFiles('e2e/fixtures/sideways-small.jpg');
  await page.getByRole('button', { name: 'Salvar' }).click();

  await expect(page.getByText('Salvo: foto da fazenda')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Ajustes' })).toBeVisible();
  await expect(page.getByAltText('Foto da fazenda')).toHaveJSProperty('naturalWidth', 200);
  await expect(page.getByText(/^2 anotações e 1 foto ainda não foram/)).toBeVisible();
});

test('the home screen shows the new photo', async ({ page }) => {
  await page.goto('/settings/farm-photo');
  await page.getByLabel('Da galeria').setInputFiles('e2e/fixtures/sideways-small.jpg');
  await page.getByRole('button', { name: 'Salvar' }).click();

  await page.getByRole('link', { name: 'Início' }).click();

  await expect(page.getByRole('heading', { name: /Rosana/ })).toBeVisible();
  await expect(page.locator('main img').first()).toHaveJSProperty('naturalWidth', 200);
});

test('the photo is chosen and saved with the text at 200%', async ({ page }) => {
  await page.goto('/settings');
  await page.addStyleTag({ content: 'html { font-size: 200%; }' });

  await page.getByRole('link', { name: 'Trocar foto da fazenda' }).click();
  await page.getByLabel('Da galeria').setInputFiles('e2e/fixtures/sideways-small.jpg');
  await page.getByRole('button', { name: 'Salvar' }).click();

  await expect(page.getByText('Salvo: foto da fazenda')).toBeVisible();
  await expect(page.getByAltText('Foto da fazenda')).toHaveJSProperty('naturalWidth', 200);
});
