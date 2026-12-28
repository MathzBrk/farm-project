import { expect, test } from '@playwright/test';

import { invitedFamily } from './invited-family';

test('the app opens at any address without internet', async ({ page, context }) => {
  const { rosana } = invitedFamily();
  await page.goto('/');
  await page.getByLabel('Código do convite').fill(rosana);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('heading', { name: /Rosana/ })).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);

  await page.goto('/animals');

  await expect(page.getByRole('heading', { name: 'Animais' })).toBeVisible();
  await expect(page.getByText('Nenhum animal por enquanto.')).toBeVisible();
});

test('the API is never answered by the files of the app', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  const online = await page.goto('/api/sync/pull');
  await page.goto('/');
  await context.setOffline(true);

  const offline = page.evaluate(() => fetch('/api/sync/pull'));

  await expect(offline).rejects.toThrow('Failed to fetch');
  expect(online?.status()).toBe(401);
});

test('the browser can install it, with its name and icons', async ({ page, request }) => {
  await page.goto('/');
  const address = await page.locator('link[rel="manifest"]').getAttribute('href');

  const manifest = (await (await request.get(address ?? '')).json()) as {
    name: string;
    display: string;
    icons: { src: string }[];
  };

  expect(manifest).toMatchObject({ name: 'Roça', display: 'standalone' });
  for (const { src } of [...manifest.icons, { src: '/apple-touch-icon.png' }]) {
    expect((await request.get(src)).headers()['content-type']).toBe('image/png');
  }
});
