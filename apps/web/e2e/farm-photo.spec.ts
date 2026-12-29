import { expect, test } from './test';

test('the farm gets a new photo in "Ajustes"', async ({ page }) => {
  await page.goto('/settings');

  await page.getByRole('link', { name: 'Trocar foto da fazenda' }).click();
  await page.getByLabel('Da galeria').setInputFiles('e2e/fixtures/sideways-small.jpg');
  await page.getByRole('button', { name: 'Salvar' }).click();

  await expect(page.getByText('Salvo: foto da fazenda')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Ajustes' })).toBeVisible();
  await expect(page.getByAltText('Foto da fazenda')).toHaveJSProperty('naturalWidth', 200);
  await expect(page.getByText(/^2 anotações e 1 foto ainda não foram/)).toBeVisible();
});

test('the home screen shows the new photo', async ({ page }) => {
  await page.goto('/settings/farm-photo');
  await page.getByLabel('Da galeria').setInputFiles('e2e/fixtures/sideways-small.jpg');
  await page.getByRole('button', { name: 'Salvar' }).click();

  await page.getByRole('link', { name: 'Início' }).click();

  await expect(page.getByRole('heading', { name: /Rosana/ })).toBeVisible();
  await expect(page.locator('main img').first()).toHaveJSProperty('naturalWidth', 200);
});

test('the photo is chosen and saved with the text at 200%', async ({ page }) => {
  await page.goto('/settings');
  await page.addStyleTag({ content: 'html { font-size: 200%; }' });

  await page.getByRole('link', { name: 'Trocar foto da fazenda' }).click();
  await page.getByLabel('Da galeria').setInputFiles('e2e/fixtures/sideways-small.jpg');
  await page.getByRole('button', { name: 'Salvar' }).click();

  await expect(page.getByText('Salvo: foto da fazenda')).toBeVisible();
  await expect(page.getByAltText('Foto da fazenda')).toHaveJSProperty('naturalWidth', 200);
});

test('the greeting can be read over a white photo', async ({ page }) => {
  const white =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVR4nGP4DwABAQEAsTj2FAAAAABJRU5ErkJggg==';
  await page.goto('/settings/farm-photo');
  await page.getByLabel('Da galeria').setInputFiles({
    name: 'white.png',
    mimeType: 'image/png',
    buffer: Buffer.from(white, 'base64'),
  });
  await page.getByRole('button', { name: 'Salvar' }).click();
  await page.getByRole('link', { name: 'Início' }).click();
  const greeting = page.getByRole('heading', { name: /Rosana/ });
  await expect(greeting).toBeVisible();
  await expect(page.locator('main img').first()).toHaveJSProperty('naturalWidth', 1);

  // What is behind the words, without them.
  await page.addStyleTag({ content: 'h1, p { color: transparent !important; }' });
  const date = greeting.locator('xpath=preceding-sibling::p');
  const behind = [await date.screenshot(), await greeting.screenshot()];

  // WCAG AA, in the lightest point: 4.5 for the date, and 3 for large text.
  const [dateContrast = 0, greetingContrast = 0] = await Promise.all(
    behind.map((image) => page.evaluate(contrastWithWhite, image.toString('base64'))),
  );
  expect(dateContrast).toBeGreaterThanOrEqual(4.5);
  expect(greetingContrast).toBeGreaterThanOrEqual(3);
});

/** Runs in the page. The contrast of white with the lightest point of an image, as in WCAG. */
async function contrastWithWhite(png: string): Promise<number> {
  const bytes = Uint8Array.from(atob(png), (char) => char.charCodeAt(0));
  const image = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
  const canvas = new OffscreenCanvas(image.width, image.height);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('This browser cannot draw');
  context.drawImage(image, 0, 0);
  const { data } = context.getImageData(0, 0, image.width, image.height);
  // The picture is grey, so one channel is enough.
  const lightest = data.reduce((most, value, i) => (i % 4 === 0 ? Math.max(most, value) : most), 0);
  const channel = lightest / 255;
  const luminance = channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  return 1.05 / (luminance + 0.05);
}
