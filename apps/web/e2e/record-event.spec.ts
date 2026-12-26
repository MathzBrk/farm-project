import { expect, test } from './test';

test('an inseminated cow waits for the answer', async ({ page }) => {
  await page.goto('/animals');
  await page.getByRole('link', { name: /Boneca/ }).click();
  await page.getByRole('link', { name: 'Inseminou' }).click();
  await page.getByRole('radio', { name: 'Ontem' }).check();
  await page.getByRole('radio', { name: 'Radar' }).check();

  await page.getByRole('button', { name: 'Salvar' }).click();

  await expect(page.getByText('Salvo: inseminação')).toBeVisible();
  await expect(page.getByText('em 13/12/2026')).toBeVisible();
  await expect(page.getByText('Sêmen Radar')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Ficou prenhe' })).toBeVisible();
});

test('a confirmed pregnancy shows around when the calf comes', async ({ page }) => {
  await page.goto('/animals');
  await page.getByRole('link', { name: /Estrela.*031/ }).click();
  await page.getByRole('link', { name: 'Ficou prenhe' }).click();

  await page.getByRole('button', { name: 'Salvar' }).click();

  await expect(page.getByText('Salvo: ficou prenhe')).toBeVisible();
  await expect(page.getByText('desde 14/12')).toBeVisible();
  await expect(page.getByText(/^por volta de/)).toBeVisible();
});

test('a photo taken now becomes the photo of the animal', async ({ page }) => {
  await page.goto('/animals');
  await page.getByRole('link', { name: /Morena/ }).click();
  await page.getByRole('link', { name: 'Foto', exact: true }).click();
  await page.getByLabel('Tirar foto').setInputFiles('src/mock/photos/boneca-small.jpg');

  await page.getByRole('button', { name: 'Salvar' }).click();

  await expect(page.getByRole('img', { name: 'Foto de Morena' })).toBeVisible();
});

test('a calving puts the calf in the herd', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Parto' }).click();
  await page.getByRole('link', { name: /Estrela.*sem brinco/ }).click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('radio', { name: 'Fêmea' }).check();
  await page.getByLabel('Nome (se já tiver)').fill('Lua');

  await page.getByRole('button', { name: 'Salvar parto' }).click();

  await expect(page.getByRole('heading', { name: 'Nasceu uma bezerra!' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Lua/ })).toBeVisible();
});
