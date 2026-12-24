import { readFileSync } from 'node:fs';
import { Page, expect, test } from '@playwright/test';

const PASSWORD = 'MiClave2026';

const newEmail = () => `web-${crypto.randomUUID()}@example.com`;

async function register(page: Page, email = newEmail()): Promise<string> {
  await page.goto('/register');
  await page.getByLabel('Nombre').fill('Ana');
  await page.getByLabel('Correo').fill(email);
  await page.getByLabel('Contraseña (mínimo 8 caracteres)').fill(PASSWORD);
  await page.getByLabel('Repetir contraseña').fill(PASSWORD);
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await expect(page).toHaveURL('/summary');
  return email;
}

async function changePassword(page: Page, from: string, to: string): Promise<void> {
  await page.getByRole('button', { name: 'Cambiar contraseña' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Contraseña actual').fill(from);
  await dialog.getByLabel('Nueva contraseña (mínimo 8)').fill(to);
  await dialog.getByLabel('Repetir nueva contraseña').fill(to);
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText('Contraseña cambiada.')).toBeVisible();
}

async function login(page: Page, email: string, password: string): Promise<void> {
  await page.getByLabel('Correo').fill(email);
  await page.getByLabel('Contraseña').fill(password);
  await page.getByRole('button', { name: 'Entrar' }).click();
}

test('tres pestañas que renuevan a la vez no se expulsan entre sí', async ({ context, page }) => {
  const email = await register(page);
  const tabs = [page, await context.newPage(), await context.newPage()];
  for (let round = 0; round < 4; round++) {
    await Promise.all(tabs.map((tab) => tab.goto('/settings')));
    for (const tab of tabs) await expect(tab.getByText(email)).toBeVisible();
  }
  // Cada una usa el access token que le pasó la última en renovar, también tras cerrarse todas las sesiones
  await changePassword(tabs[0], PASSWORD, 'Segunda2026');
  await changePassword(tabs[1], 'Segunda2026', 'Tercera2026');
  await changePassword(tabs[2], 'Tercera2026', PASSWORD);

  await tabs[1].getByRole('button', { name: 'Cerrar sesión' }).click();
  for (const tab of tabs) await expect(tab).toHaveURL('/login');
});

test('cerrar sesión la anula en el servidor', async ({ page, request }) => {
  await register(page);
  await page.goto('/settings');
  const refreshToken = await page.evaluate(() => localStorage.getItem('finanzas.refresh-token'));
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(page).toHaveURL('/login');
  const answer = await request.post('/api/v1/auth/refresh', { data: { refreshToken } });
  expect(answer.status()).toBe(401);
});

test('si se pierde la respuesta al renovar, la sesión sigue', async ({ page }) => {
  const email = await register(page);
  let lost = 0;
  await page.route('**/auth/refresh', async (route) => {
    if (lost === 0) {
      lost++;
      const response = await route.fetch(); // El servidor sí renovó
      expect(response.status()).toBe(200);
      return route.abort();
    }
    return route.continue();
  });
  await page.goto('/settings');
  await expect(page.getByText(email)).toBeVisible();
  expect(lost).toBe(1);
});

test('recuperar la contraseña con el enlace del correo', async ({ browser, page }) => {
  const email = await register(page);
  const other = await (await browser.newContext()).newPage();
  await other.goto('/forgot-password');
  await other.getByLabel('Correo').fill(email);
  await other.getByRole('button', { name: 'Enviar enlace' }).click();
  await expect(other.getByRole('heading', { name: 'Revisa tu correo' })).toBeVisible();

  // Sin servidor de correo, el backend de pruebas escribe el mensaje en su log
  const link = () => {
    const log = readFileSync(process.env['API_LOG'] ?? '', 'utf8');
    const mail = log.slice(Math.max(0, log.lastIndexOf(`para=${email}`)));
    return /\/reset-password#token=[\w-]+/.exec(mail)?.[0] ?? '';
  };
  await expect.poll(link).toContain('token=');
  const wanted = link();
  await other.goto(wanted);
  await other.getByLabel('Nueva contraseña').fill('Recuperada2026');
  await other.getByLabel('Repetir contraseña').fill('Recuperada2026');
  await other.getByRole('button', { name: 'Guardar contraseña' }).click();
  await expect(other).toHaveURL('/login');
  await login(other, email, PASSWORD);
  await expect(other.getByText('incorrectos')).toBeVisible();
  await login(other, email, 'Recuperada2026');
  await expect(other).toHaveURL('/summary');

  // La sesión que había en el otro equipo quedó cerrada, y lo explica
  await page.goto('/week');
  await expect(page).toHaveURL('/login?returnUrl=%2Fweek');
  await expect(page.getByText('Tu sesión terminó')).toBeVisible();

  // El enlace sirve una sola vez
  const third = await (await browser.newContext()).newPage();
  await third.goto(wanted);
  await third.getByLabel('Nueva contraseña').fill('OtraMas2026');
  await third.getByLabel('Repetir contraseña').fill('OtraMas2026');
  await third.getByRole('button', { name: 'Guardar contraseña' }).click();
  await expect(third.getByRole('heading', { name: 'Este enlace ya no sirve' })).toBeVisible();
});
