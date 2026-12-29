import { expect, test } from './test';

// Both were taken sideways, and say so together with the place: red on the left, blue on the
// right. Turned as the camera asks, red is on top.
for (const { file, width, height } of [
  { file: 'sideways-large.jpg', width: 800, height: 1600 },
  { file: 'sideways-small.jpg', width: 200, height: 400 },
]) {
  test(`${file} is kept upright, not too large and without its place`, async ({ page }) => {
    await page.goto('/animals');
    await page.getByRole('link', { name: /Morena/ }).click();
    await page.getByRole('link', { name: 'Foto', exact: true }).click();

    await page.getByLabel('Da galeria').setInputFiles(`e2e/fixtures/${file}`);

    const kept = await page.getByAltText('Foto escolhida').evaluate(async (image) => {
      const picture = image as HTMLImageElement;
      await picture.decode();
      const bytes = await (await fetch(picture.src)).arrayBuffer();
      const canvas = document.createElement('canvas');
      canvas.width = picture.naturalWidth;
      canvas.height = picture.naturalHeight;
      const context = canvas.getContext('2d');
      context?.drawImage(picture, 0, 0);
      const colorAt = (y: number) => [...(context?.getImageData(5, y, 1, 1).data ?? [])];
      return {
        width: picture.naturalWidth,
        height: picture.naturalHeight,
        text: new TextDecoder('latin1').decode(bytes),
        top: colorAt(5),
        bottom: colorAt(canvas.height - 5),
      };
    });
    expect(kept).toMatchObject({ width, height });
    expect(kept.text).not.toContain('Exif');
    expect(kept.top[0]).toBeGreaterThan(kept.top[2] ?? 0);
    expect(kept.bottom[2]).toBeGreaterThan(kept.bottom[0] ?? 0);
  });
}
