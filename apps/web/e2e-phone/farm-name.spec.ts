import { expect, test } from '@playwright/test';

import { invitedFamily } from './invited-family';

test('a farm name changed without internet reaches the other phone', async ({
  page,
  context,
  request,
  browser,
}) => {
  const { rosana, junior } = await invitedFamily(request);
  await page.goto('/');
  await page.getByLabel('Código do convite').fill(rosana.code);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.getByRole('link', { name: 'Ajustes de Rosana' }).click();
  await expect(page.getByText('Tudo enviado.')).toBeVisible();
  await context.setOffline(true);
  await page.getByRole('link', { name: 'Trocar nome da fazenda' }).click();
  await page.getByLabel('Qual é o nome?').fill('Sítio Novo');
  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByRole('heading', { name: 'Sítio Novo' })).toBeVisible();
  await expect(page.getByText(/^1 anotação ainda não foi/)).toBeVisible();

  await context.setOffline(false);

  await expect(page.getByText('Tudo enviado.')).toBeVisible();
  const phoneOfJunior = await browser.newContext();
  const other = await phoneOfJunior.newPage();
  await other.goto('/');
  await other.getByLabel('Código do convite').fill(junior.code);
  await other.getByRole('button', { name: 'Entrar' }).click();
  await expect(other.getByText(/ · Sítio Novo$/)).toBeVisible();
});
