import { expect, test } from './test';

test('the farm gets a new name in "Ajustes", and the home screen shows it', async ({ page }) => {
  await page.goto('/settings');
  await page.getByRole('link', { name: 'Trocar nome da fazenda' }).click();
  await page.getByLabel('Qual é o nome?').fill('Sítio Novo');
  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByRole('heading', { name: 'Sítio Novo' })).toBeVisible();

  await page.getByRole('link', { name: 'Início' }).click();

  await expect(page.getByText(/ · Sítio Novo$/)).toBeVisible();
});

test('a long name without spaces does not make the page wider', async ({ page }) => {
  await page.goto('/settings/farm-name');
  await page.getByLabel('Qual é o nome?').fill('Fazenda'.repeat(28));

  await page.getByRole('button', { name: 'Salvar' }).click();

  await expect(page.getByText('Salvo: nome da fazenda')).toBeVisible();
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(scrollWidth).toBe(clientWidth);
});
