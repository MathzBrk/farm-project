import { expect, test } from './test';

const ESTRELA = '/animals/00000003-0000-4000-8000-000000000001';

test('a photo of the history opens whole, and "Fechar" returns to the same place', async ({
  page,
}) => {
  await page.goto(`${ESTRELA}?tab=history`);
  const older = page.getByRole('link', { name: 'Foto de Estrela em 08/09/2024' });
  const place = await page.evaluate(() => {
    window.scrollTo(0, document.documentElement.scrollHeight);
    return window.scrollY;
  });
  await older.click();
  const photo = page.getByRole('img', { name: 'Foto de Estrela em 08/09/2024' });
  await expect(photo).toBeInViewport({ ratio: 1 });

  await page.getByRole('button', { name: 'Fechar' }).click();

  await expect(page.getByRole('tab', { name: 'Histórico' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(place);
  expect(place).toBeGreaterThan(0);
});

test('the photo keeps its shape', async ({ page }) => {
  await page.goto(ESTRELA);

  await page.getByRole('link', { name: 'Foto de Estrela' }).click();

  // The file is 720 × 480, and the small image before it is a square.
  const photo = page.getByRole('img', { name: 'Foto de Estrela em 13/12/2026' });
  await expect
    .poll(async () => {
      const box = await photo.boundingBox();
      return box && box.width / box.height;
    })
    .toBeCloseTo(1.5, 1);
});

test('the photos of the history return to the side where they were', async ({ page }) => {
  await page.setViewportSize({ width: 240, height: 844 });
  await page.goto(`${ESTRELA}?tab=history`);
  const photos = page.getByRole('list').filter({ has: page.getByRole('img') });
  await photos.evaluate((list) => {
    list.scrollLeft = 60;
  });
  await page.getByRole('link', { name: 'Foto de Estrela em 08/09/2024' }).click();
  await expect(page.getByRole('button', { name: 'Fechar' })).toBeVisible();

  await page.goBack();

  await expect(photos).toBeVisible();
  expect(await photos.evaluate((list) => list.scrollLeft)).toBeGreaterThan(0);
});

test('the back button of the phone closes the photo of the profile', async ({ page }) => {
  await page.goto(ESTRELA);
  await page.getByRole('link', { name: 'Foto de Estrela' }).click();
  await expect(page.getByRole('button', { name: 'Fechar' })).toBeVisible();

  await page.goBack();

  await expect(page.getByRole('heading', { name: 'Estrela' })).toBeVisible();
});

for (const { pace, pause } of [
  { pace: 'quick', pause: 0 },
  { pace: 'slow', pause: 250 },
]) {
  test(`two ${pace} taps zoom the photo`, async ({ page }) => {
    // The zoom moves with the clock, which is stopped in the other tests.
    await page.clock.setSystemTime('2026-12-14T12:00:00.000Z');
    await page.goto(ESTRELA);
    await page.getByRole('link', { name: 'Foto de Estrela' }).click();
    const photo = page.getByRole('img', { name: 'Foto de Estrela em 13/12/2026' });
    await expect(photo).toBeInViewport({ ratio: 1 });
    const whole = await photo.boundingBox();

    await page.touchscreen.tap(195, 450);
    await page.waitForTimeout(pause);
    await page.touchscreen.tap(195, 450);

    await expect
      .poll(async () => (await photo.boundingBox())?.width)
      .toBeCloseTo((whole?.width ?? 0) * 2.5, 0);
  });
}

test('two more taps show the whole photo again', async ({ page }) => {
  await page.clock.setSystemTime('2026-12-14T12:00:00.000Z');
  await page.goto(ESTRELA);
  await page.getByRole('link', { name: 'Foto de Estrela' }).click();
  const photo = page.getByRole('img', { name: 'Foto de Estrela em 13/12/2026' });
  await expect(photo).toBeInViewport({ ratio: 1 });
  await page.touchscreen.tap(195, 450);
  await page.touchscreen.tap(195, 450);
  await expect(photo).not.toBeInViewport({ ratio: 1 });

  await page.touchscreen.tap(195, 450);
  await page.touchscreen.tap(195, 450);

  await expect(photo).toBeInViewport({ ratio: 1 });
});

test('an older photo becomes the main one', async ({ page }) => {
  await page.goto(`${ESTRELA}?tab=history`);
  await page.getByRole('link', { name: 'Foto de Estrela em 08/09/2024' }).click();

  await page.getByRole('button', { name: 'Usar como foto principal' }).click();

  await expect(page.getByText('Foto principal trocada')).toBeVisible();
  await page.getByRole('link', { name: 'Foto de Estrela', exact: true }).click();
  await expect(page.getByRole('heading', { name: '08/09/2024' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Voltar a usar a mais recente' })).toBeVisible();
});

test('a deleted photo gives its place to the next one', async ({ page }) => {
  await page.goto(`${ESTRELA}?tab=history`);
  await page.getByRole('link', { name: 'Foto de Estrela', exact: true }).click();
  await page.getByRole('button', { name: 'Apagar foto' }).click();
  await expect(page.getByText('Ela some para toda a família.')).toBeVisible();

  await page.getByRole('button', { name: 'Apagar foto' }).click();

  await expect(page.getByText('Foto apagada')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Foto de Estrela em 13/12/2026' })).toBeHidden();
  await page.getByRole('link', { name: 'Foto de Estrela', exact: true }).click();
  await expect(page.getByRole('heading', { name: '08/09/2024' })).toBeVisible();
});

test('two quick taps on "Apagar foto" do not delete it', async ({ page }) => {
  await page.goto(ESTRELA);
  await page.getByRole('link', { name: 'Foto de Estrela' }).click();
  const button = await page.getByRole('button', { name: 'Apagar foto' }).boundingBox();
  const x = (button?.x ?? 0) + (button?.width ?? 0) / 2;
  const y = (button?.y ?? 0) + (button?.height ?? 0) / 2;

  await page.touchscreen.tap(x, y);
  await page.touchscreen.tap(x, y);

  await expect(page.getByText('Ela some para toda a família.')).toBeHidden();
  await expect(page.getByRole('heading', { name: '13/12/2026' })).toBeVisible();
});
