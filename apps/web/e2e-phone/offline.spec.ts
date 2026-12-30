import { expect, test } from '@playwright/test';

import { invitedFamily } from './invited-family';

test('the app opens at any address without internet', async ({ page, context, request }) => {
  const { rosana } = await invitedFamily(request);
  await page.goto('/');
  await page.getByLabel('Código do convite').fill(rosana.code);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('heading', { name: /Rosana/ })).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);

  await page.goto('/animals');

  await expect(page.getByRole('heading', { name: 'Animais' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Boneca/ })).toBeVisible();
});

test('a record waiting on the phone is still there after opening the app again', async ({
  page,
  context,
  request,
}) => {
  const { rosana } = await invitedFamily(request);
  await page.goto('/');
  await page.getByLabel('Código do convite').fill(rosana.code);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.getByRole('link', { name: 'Animais' }).click();
  await page.getByRole('link', { name: /Boneca/ }).click();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);
  await page.getByRole('link', { name: 'Inseminou' }).click();
  await page.getByRole('radio', { name: 'Não sei' }).check();
  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByText('Sêmen não anotado')).toBeVisible();

  await page.reload();

  await expect(page.getByText('Sêmen não anotado')).toBeVisible();
});

test('a photo waiting on the phone is still there after opening the app again', async ({
  page,
  context,
  request,
}) => {
  const { rosana } = await invitedFamily(request);
  await page.goto('/');
  await page.getByLabel('Código do convite').fill(rosana.code);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.getByRole('link', { name: 'Animais' }).click();
  await page.getByRole('link', { name: /Boneca/ }).click();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);
  await page.getByRole('link', { name: 'Foto', exact: true }).click();
  await page.getByLabel('Tirar foto').setInputFiles('e2e/fixtures/sideways-large.jpg');
  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByRole('img', { name: 'Foto de Boneca' })).toBeVisible();

  await page.reload();

  const photo = page.getByRole('img', { name: 'Foto de Boneca' });
  // The file, which still has to be sent, and not only its small image.
  await expect(photo).toHaveJSProperty('naturalWidth', 800);
});

test('a photo opens in full screen when the internet goes the first time the app is open', async ({
  page,
  context,
  request,
}) => {
  const { rosana } = await invitedFamily(request);
  await page.goto('/');
  await page.getByLabel('Código do convite').fill(rosana.code);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.getByRole('link', { name: 'Animais' }).click();
  await page.getByRole('link', { name: /Boneca/ }).click();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);
  await page.getByRole('link', { name: 'Foto', exact: true }).click();
  await page.getByLabel('Tirar foto').setInputFiles('e2e/fixtures/sideways-small.jpg');
  await page.getByRole('button', { name: 'Salvar' }).click();

  await page.getByRole('link', { name: 'Foto de Boneca' }).click();

  await expect(page.getByRole('button', { name: 'Usar como foto principal' })).toBeVisible();
  await expect(page.getByRole('img', { name: /^Foto de Boneca em/ })).toBeInViewport();
});

test('a photo opens in full screen after opening the app without internet', async ({
  page,
  context,
  request,
}) => {
  const { rosana } = await invitedFamily(request);
  await page.goto('/');
  await page.getByLabel('Código do convite').fill(rosana.code);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.getByRole('link', { name: 'Animais' }).click();
  await page.getByRole('link', { name: /Boneca/ }).click();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);
  // From here on, the files of the app only come from the service worker.
  await page.reload();
  await page.getByRole('link', { name: 'Foto', exact: true }).click();
  await page.getByLabel('Tirar foto').setInputFiles('e2e/fixtures/sideways-small.jpg');
  await page.getByRole('button', { name: 'Salvar' }).click();

  await page.getByRole('link', { name: 'Foto de Boneca' }).click();

  await expect(page.getByRole('button', { name: 'Usar como foto principal' })).toBeVisible();
  await expect(page.getByRole('img', { name: /^Foto de Boneca em/ })).toBeInViewport();
});

test('an address of the API does not open the app', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();

  const answer = await page.goto('/api/sync/pull');

  expect(answer?.status()).toBe(401);
});

test('the API has no saved answer without internet', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await context.setOffline(true);

  const answer = page.evaluate(() => fetch('/api/sync/pull'));

  await expect(answer).rejects.toThrow('Failed to fetch');
});

test('a new version waits while the app is open', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.getByLabel('Código do convite').fill('ABCD');

  // Another address of the same file is, for the browser, a new version.
  const versions = await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.register('/sw.js?new-version');
    const installing = registration.installing;
    await new Promise<void>((resolve) => {
      installing?.addEventListener('statechange', () => {
        // Long enough for a version that does not wait to take over.
        if (installing.state === 'installed') setTimeout(resolve, 500);
      });
    });
    const { active, waiting } = registration;
    return { active: active?.scriptURL, waiting: waiting?.scriptURL };
  });

  expect(versions.waiting).toMatch(/new-version$/);
  expect(versions.active).toMatch(/sw\.js$/);
  await expect(page.getByLabel('Código do convite')).toHaveValue('ABCD');
});

test('the browser can install it, with its name and icons', async ({ page, request }) => {
  await page.goto('/');
  const address = await page.locator('link[rel="manifest"]').getAttribute('href');

  const manifest = (await (await request.get(address ?? '')).json()) as {
    name: string;
    short_name: string;
    display: string;
    icons: { src: string }[];
  };

  expect(manifest).toMatchObject({
    name: 'Caderno do Curral',
    short_name: 'Caderno',
    display: 'standalone',
  });
  for (const { src } of [...manifest.icons, { src: '/apple-touch-icon.png' }]) {
    expect((await request.get(src)).headers()['content-type']).toBe('image/png');
  }
});
