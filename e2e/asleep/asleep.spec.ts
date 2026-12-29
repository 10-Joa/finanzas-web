import { Page, expect, test } from '@playwright/test';
import { ok, signedIn } from '../support';

/** La web que se publica, con el servidor en otro dominio y dormido. */
const notice = (page: Page) => page.locator('app-wake-notice');
const TEXT = 'se está despertando';

/** Lo que se pidió al API, en orden, y si el servidor ya está despierto. */
async function sleeping(page: Page) {
  const server = { awake: false, asked: [] as string[] };
  await page.route('**/actuator/health/liveness', (route) =>
    server.awake ? route.fulfill({ json: { status: 'UP' } }) : route.abort(),
  );
  page.on('request', (request) => {
    if (request.url().includes('/api/v1/')) server.asked.push(new URL(request.url()).pathname);
  });
  return server;
}

test('avisa, no pide nada hasta que despierta y renueva la sesión una sola vez', async ({
  page,
}) => {
  await signedIn(page);
  const server = await sleeping(page);
  await page.goto('/summary');
  await expect(notice(page)).toContainText(TEXT);
  expect(server.asked).toEqual([]);
  server.awake = true;
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(notice(page)).toBeEmpty();
  expect(server.asked.filter((path) => path.endsWith('/auth/refresh'))).toHaveLength(1);
  // La política de seguridad deja llamar a ese dominio
  expect(await page.evaluate(() => (window as { blocked?: string[] }).blocked)).toEqual([]);
});

test('con un diálogo abierto el aviso se ve y se puede leer', async ({ page }) => {
  await page.clock.install();
  await signedIn(page, { 'POST /accounts': ok({ id: 'a-1' }, 201) });
  const server = await sleeping(page);
  server.awake = true;
  await page.goto('/accounts');
  await page.getByRole('button', { name: 'Nueva cuenta' }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Nombre').fill('Ahorros');
  server.awake = false;
  await page.clock.fastForward('11:00');
  await dialog.locator('button[type=submit]').click();
  await expect(notice(page)).toContainText(TEXT);
  // Por rol: si el diálogo la ocultara al lector de pantalla, no aparecería
  await expect(page.getByRole('status').filter({ hasText: TEXT })).toBeInViewport();
  server.awake = true;
  await expect(dialog).toHaveCount(0);
});

test('si lo que falla es la conexión, lo dice enseguida y no culpa al servidor', async ({
  page,
}) => {
  await signedIn(page);
  await sleeping(page);
  await page.route('**/index.html?ngsw-bypass', (route) => route.abort());
  await page.goto('/summary');
  await expect(page.getByRole('button', { name: 'Reintentar' })).toBeVisible();
  await expect(notice(page)).toBeEmpty();
});
