import { expect, test } from '@playwright/test';

import { invitedFamily } from './invited-family';

test('what one person records without internet reaches the phone of the other', async ({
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
  await page.getByRole('link', { name: 'Inseminou' }).click();
  await page.getByRole('radio', { name: 'Outro', exact: true }).check();
  await page.getByLabel('Nome do sêmen').fill('Radar');
  await page.getByRole('button', { name: 'Salvar' }).click();
  await page.getByRole('link', { name: /^Ajustes/ }).click();
  await expect(page.getByText(/^1 registro ainda não foi/)).toBeVisible();

  await context.setOffline(false);

  await expect(page.getByText('Tudo enviado.')).toBeVisible();
  const phoneOfJunior = await browser.newContext();
  const other = await phoneOfJunior.newPage();
  await other.goto('/');
  await other.getByLabel('Código do convite').fill(junior.code);
  await other.getByRole('button', { name: 'Entrar' }).click();
  await other.getByRole('link', { name: 'Animais' }).click();
  await other.getByRole('link', { name: /Boneca/ }).click();
  await expect(other.getByText('Sêmen Radar')).toBeVisible();
  await expect(other.getByText(/por Rosana$/)).toBeVisible();
});

test('a record that the family cannot keep gives a notice', async ({ page, request, browser }) => {
  const { rosana, junior } = await invitedFamily(request);
  await page.goto('/');
  await page.getByLabel('Código do convite').fill(rosana.code);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.getByRole('link', { name: 'Animais' }).click();
  await page.getByRole('link', { name: /Boneca/ }).click();
  await page.context().setOffline(true);
  await page.getByRole('link', { name: 'Vendeu ou morreu' }).click();
  await page.getByRole('radio', { name: 'Morreu' }).check();
  await page.getByRole('button', { name: 'Salvar' }).click();
  await page.getByRole('link', { name: /^Ajustes/ }).click();
  const phoneOfJunior = await browser.newContext();
  const other = await phoneOfJunior.newPage();
  await other.goto('/');
  await other.getByLabel('Código do convite').fill(junior.code);
  await other.getByRole('button', { name: 'Entrar' }).click();
  await other.getByRole('link', { name: 'Animais' }).click();
  await other.getByRole('link', { name: /Boneca/ }).click();
  await other.getByRole('link', { name: 'Vendeu ou morreu' }).click();
  await other.getByRole('radio', { name: 'Vendeu' }).check();
  await other.getByRole('button', { name: 'Salvar' }).click();
  await other.getByRole('link', { name: /^Ajustes/ }).click();
  await expect(other.getByText('Tudo enviado.')).toBeVisible();

  await page.context().setOffline(false);

  await expect(page.getByText('Saiu da fazenda · Boneca · Hoje', { exact: true })).toBeVisible();
  await expect(page.getByText('Isso já foi anotado.')).toBeVisible();
  await expect(page.getByRole('link', { name: /tem algo que não deu certo/ })).toBeVisible();
});

test('what was recorded stays when the session ends', async ({ page, request }) => {
  const { rosana } = await invitedFamily(request);
  await page.goto('/');
  await page.getByLabel('Código do convite').fill(rosana.code);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.getByRole('link', { name: 'Animais' }).click();
  await page.getByRole('link', { name: /Boneca/ }).click();
  rosana.endAccess();
  await page.getByRole('link', { name: 'Inseminou' }).click();
  await page.getByRole('radio', { name: 'Outro', exact: true }).check();
  await page.getByLabel('Nome do sêmen').fill('Radar');
  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByText('Sêmen Radar')).toBeVisible();

  await page.reload();

  await expect(page.getByText('Sêmen Radar')).toBeVisible();
  await page.getByRole('link', { name: /precisa de um código novo/ }).click();
  await expect(page.getByText(/Nada se perdeu: 1 registro espera aqui/)).toBeVisible();
});
