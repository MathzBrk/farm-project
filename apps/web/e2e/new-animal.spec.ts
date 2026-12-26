import { expect, test } from './test';

test('an animal can be registered with only its sex', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Novo animal' }).click();
  await page.getByRole('button', { name: 'Pular, tiro depois' }).click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('radio', { name: 'Fêmea' }).check();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('radio', { name: 'Já estava aqui' }).check();

  await page.getByRole('button', { name: 'Salvar' }).click();

  await expect(page.getByRole('heading', { name: 'Fêmea sem nome' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Inseminou' })).toBeVisible();
});

test('a repeated tag blocks the step', async ({ page }) => {
  await page.goto('/animals/new');
  await page.getByRole('button', { name: 'Continuar' }).click();

  await page.getByLabel('Número do brinco').fill('31');

  await expect(page.getByText('Esse número já é da Estrela. Confira o brinco.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Troque o número' })).toBeDisabled();
});
