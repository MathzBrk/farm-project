import { expect, test } from '../e2e/test';

test('a visitor records the calving of the cow that is about to calve', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Como se anota um parto/ }).click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('radio', { name: 'Fêmea' }).check();

  await page.getByRole('button', { name: 'Salvar parto' }).click();

  await expect(page.getByRole('heading', { name: 'Nasceu uma bezerra!' })).toBeVisible();
  await expect(page.getByText('Fazenda de demonstração')).toBeVisible();
});

test('nothing goes to another address', async ({ page, baseURL }) => {
  const others: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).origin !== baseURL) others.push(request.url());
  });
  await page.goto('/');
  await page.getByRole('button', { name: /A história da Estrela/ }).click();
  await page.getByRole('link', { name: 'Ajustes' }).click();

  await page.getByRole('link', { name: 'Trocar nome da fazenda' }).click();
  await page.getByLabel('Qual é o nome?').fill('Sítio Novo');
  await page.getByRole('button', { name: 'Salvar' }).click();

  await expect(page.getByRole('heading', { name: 'Sítio Novo' })).toBeVisible();
  expect(others).toEqual([]);
});

test('the site has its own name', async ({ page }) => {
  await page.goto('/');

  await expect(page).toHaveTitle('Caderno do Curral: demonstração');
});
