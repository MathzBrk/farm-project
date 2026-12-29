import { expect, test } from '@playwright/test';

import { invitedFamily } from './invited-family';

test('a farm photo changed without internet reaches the other phone, which then shows it offline', async ({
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
  await page.getByRole('link', { name: 'Trocar foto da fazenda' }).click();
  await page.getByLabel('Da galeria').setInputFiles('e2e/fixtures/sideways-large.jpg');
  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByAltText('Foto da fazenda')).toHaveJSProperty('naturalHeight', 1600);
  await expect(page.getByText(/^Anotações enviadas\. 1 foto ainda não foi/)).toBeVisible();

  await context.setOffline(false);

  await expect(page.getByText('Tudo enviado.')).toBeVisible();
  const phoneOfJunior = await browser.newContext();
  const other = await phoneOfJunior.newPage();
  await other.goto('/');
  await other.getByLabel('Código do convite').fill(junior.code);
  await other.getByRole('button', { name: 'Entrar' }).click();
  await other.getByRole('link', { name: 'Ajustes de Junior' }).click();
  await expect(other.getByAltText('Foto da fazenda')).toHaveJSProperty('naturalHeight', 1600);
  await phoneOfJunior.setOffline(true);
  await other.getByRole('link', { name: 'Início' }).click();
  await expect(other.getByRole('heading', { name: /Junior/ })).toBeVisible();
  // The file, and not only its small image: upright, at the size that the other phone sent.
  const photo = other.locator('main img').first();
  await expect(photo).toHaveJSProperty('naturalWidth', 800);
  await expect(photo).toHaveJSProperty('naturalHeight', 1600);
});
