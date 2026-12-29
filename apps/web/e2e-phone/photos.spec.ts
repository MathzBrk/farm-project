import { expect, test } from '@playwright/test';

import { invitedFamily } from './invited-family';

const PHOTO = 'e2e/fixtures/sideways-large.jpg';
const STORAGE = `http://127.0.0.1:${process.env.PHONE_STORAGE_PORT ?? '4102'}/**`;

test('a photo taken without internet reaches the other phone, which then shows it offline', async ({
  page,
  context,
  request,
  browser,
}) => {
  const { rosana, junior } = await invitedFamily(request);
  await page.goto('/');
  await page.getByLabel('Código do convite').fill(rosana.code);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.getByRole('link', { name: 'Animais' }).click();
  await page.getByRole('link', { name: /Boneca/ }).click();
  await context.setOffline(true);
  await page.getByRole('link', { name: 'Foto', exact: true }).click();
  await page.getByLabel('Tirar foto').setInputFiles(PHOTO);
  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByRole('img', { name: 'Foto de Boneca' })).toBeVisible();
  await page.getByRole('link', { name: /^Ajustes/ }).click();
  await expect(page.getByText(/^Anotações enviadas\. 1 foto ainda não foi/)).toBeVisible();

  await context.setOffline(false);

  await expect(page.getByText('Tudo enviado.')).toBeVisible();
  const phoneOfJunior = await browser.newContext();
  const other = await phoneOfJunior.newPage();
  await other.goto('/');
  await other.getByLabel('Código do convite').fill(junior.code);
  await other.getByRole('button', { name: 'Entrar' }).click();
  await other.getByRole('link', { name: 'Animais' }).click();
  await other.getByRole('link', { name: /Boneca/ }).click();
  await expect(other.getByRole('img', { name: 'Foto de Boneca' })).toBeVisible();
  await phoneOfJunior.setOffline(true);
  await other.getByRole('link', { name: 'Início' }).click();
  await other.getByRole('link', { name: 'Animais' }).click();
  await other.getByRole('link', { name: /Boneca/ }).click();
  const photo = other.getByRole('img', { name: 'Foto de Boneca' });
  // The file, and not only its small image: upright, at the size that the other phone sent.
  await expect(photo).toHaveJSProperty('naturalWidth', 800);
  await expect(photo).toHaveJSProperty('naturalHeight', 1600);
});

test('a photo waits for the storage, and the records do not wait for it', async ({
  page,
  context,
  request,
}) => {
  const { rosana } = await invitedFamily(request);
  await context.route(STORAGE, (route) => route.abort());
  await page.goto('/');
  await page.getByLabel('Código do convite').fill(rosana.code);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.getByRole('link', { name: 'Animais' }).click();
  await page.getByRole('link', { name: /Boneca/ }).click();
  await page.getByRole('link', { name: 'Inseminou' }).click();
  await page.getByRole('radio', { name: 'Não sei' }).check();
  await page.getByLabel('Tirar foto').setInputFiles(PHOTO);
  await page.getByRole('button', { name: 'Salvar' }).click();
  await page.getByRole('link', { name: /^Ajustes/ }).click();
  await expect(page.getByText(/^Anotações enviadas\. 1 foto ainda não foi/)).toBeVisible();
  await context.unroute(STORAGE);

  await page.getByRole('button', { name: 'Enviar agora' }).click();

  await expect(page.getByText('Tudo enviado.')).toBeVisible();
});
