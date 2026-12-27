import { expect, test } from './test';

test('a new note shows on the profile', async ({ page }) => {
  await page.goto('/animals');
  await page.getByRole('link', { name: 'Mimosa' }).click();
  await page.getByRole('tab', { name: 'Anotações' }).click();
  await page.getByRole('link', { name: 'Anotar sobre a Mimosa' }).click();
  await page.getByLabel('O que aconteceu').fill('Tomou a vacina de raiva.');

  await page.getByRole('button', { name: 'Guardar anotação' }).click();

  await expect(page.getByText('Anotação guardada')).toBeVisible();
  await expect(page.getByText('Tomou a vacina de raiva.')).toBeVisible();
});

test('a word without its accent finds a note', async ({ page }) => {
  await page.goto('/search');
  await page.getByRole('tab', { name: 'Anotações' }).click();

  await page.getByRole('textbox', { name: 'Procurar' }).fill('remedio');

  await expect(page.getByText('2 anotações')).toBeVisible();
  await expect(page.locator('mark')).toHaveText(['remédio', 'remédio']);
});
