import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { Page, expect, test } from '@playwright/test';
import { PASSWORD, linkFor, login, mailsFor, newEmail, register } from './support';

/** Los 14 días no se pueden esperar: se adelanta la fecha en la base temporal de estas pruebas. */
function letTimePass(email: string): void {
  hurry(
    `UPDATE users SET deletion_at = now(), deletion_reminded_at = now() WHERE email = '${email}' AND deletion_at IS NOT NULL`,
  );
}

function hurry(sql: string): void {
  const container = process.env['DB_CONTAINER'] ?? '';
  const args = ['exec', container, 'psql', '-U', 'finanzas', '-d', 'finanzas', '-c', sql];
  expect(execFileSync('docker', args, { encoding: 'utf8' })).toContain('UPDATE 1');
}

test('eliminar la cuenta y pasar el espacio a quien lo compartía', async ({ browser, page }) => {
  const owner = await register(page, newEmail(), 'Ana Torres');
  await page.goto(await linkFor(owner, 'verify-email'));
  await expect(page.getByRole('heading', { name: 'Correo confirmado' })).toBeVisible();

  // Luis entra al espacio como visualizador
  const guest = newEmail();
  await page.goto('/settings');
  await page.getByRole('button', { name: '+ Invitar' }).click();
  await page.getByLabel('Correo de la persona').fill(guest);
  await page.getByLabel('Rol', { exact: true }).selectOption('VIEWER');
  await page.getByRole('button', { name: 'Copiar enlace' }).click();
  const link = await page.getByLabel('Enlace de la invitación').inputValue();
  const luis = await (await browser.newContext()).newPage();
  await luis.goto(link);
  await luis.getByLabel('Nombre').fill('Luis');
  await luis.getByLabel('Contraseña (mínimo 8)').fill(PASSWORD);
  await luis.getByRole('button', { name: 'Crear cuenta y unirme' }).click();
  await luis.goto(await linkFor(guest, 'verify-email'));
  await luis.getByRole('button', { name: 'Entrar al espacio compartido' }).click();
  await expect(luis).toHaveURL('/summary');

  // Primero, borrarlo para todos: Luis lo ve. Se arrepiente y no queda rastro
  const ask = async (choice: string) => {
    await page.goto('/settings/delete-account');
    await page.getByRole('radio', { name: choice }).check();
    await page.getByLabel('Tu contraseña').fill(PASSWORD);
    await page.getByRole('button', { name: 'Eliminar mi cuenta' }).click();
    await expect(page).toHaveURL('/login');
  };
  await page.goto('/settings/delete-account');
  const file = page.waitForEvent('download');
  await page.getByRole('button', { name: /^Descargar/ }).click();
  expect(readFileSync(await (await file).path(), 'utf8')).toContain('finanzas-backup');
  await ask('Borrarlo para todos');
  await luis.reload();
  await expect(luis.getByRole('complementary', { name: 'Este espacio se borrará' })).toBeVisible();
  await login(page, owner, PASSWORD);
  await expect(page).toHaveURL('/recover-account');
  await page.goto('/accounts');
  await expect(page).toHaveURL('/recover-account');
  // Cambia lo elegido sin que la vuelvan a sacar
  await page.getByRole('radio', { name: 'Pasarlo a Luis' }).check();
  await page.getByLabel('Tu contraseña').fill(PASSWORD);
  await page.getByRole('button', { name: 'Guardar lo elegido' }).click();
  await expect(page.getByText('Guardado. La fecha no cambia.')).toBeVisible();
  await page.getByRole('button', { name: 'Recuperar mi cuenta' }).click();
  await expect(page).toHaveURL('/summary');
  await expect(page.getByText('Recuperaste tu cuenta.')).toBeVisible();
  // Luis contaba con el espacio: se entera de que ya no será suyo
  await expect
    .poll(() => mailsFor(guest).some((mail) => mail.includes('Ana Torres recuperó su cuenta')))
    .toBe(true);
  await page.goto('/accounts');
  await expect(page.getByRole('heading', { name: 'Cuentas', level: 1 })).toBeVisible();
  await luis.reload();
  await expect(luis.getByRole('main').getByRole('heading', { level: 1 })).toBeVisible();
  await expect(luis.getByRole('complementary')).toHaveCount(0);

  // Luego se lo pasa a Luis, y llega el día
  await ask('Pasarlo a Luis');
  letTimePass(owner);
  await expect(async () => {
    await page.goto('/login');
    await login(page, owner, PASSWORD);
    await expect(page.getByRole('alert')).toContainText('incorrect', { timeout: 1000 });
  }).toPass({ timeout: 40_000, intervals: [3000] });

  await luis.goto('/settings/history');
  await expect(luis.getByText(/^Usuario eliminado \d{8}/).first()).toBeVisible();
  await expect(luis.getByText('Ana Torres')).toHaveCount(0);
  await expect(luis.getByText(/cambió el rol de Luis a dueño/)).toBeVisible();

  // El correo queda libre
  await register(page, owner, 'Ana otra vez');
});

test('eliminar un espacio: se conserva, se vuelve a pedir y desaparece', async ({ page }) => {
  const email = await register(page, newEmail(), 'Eva');
  await page.goto('/settings');
  await expect(page.getByText('Es tu único espacio')).toBeVisible();
  await page
    .getByRole('button', { name: /Espacio/ })
    .filter({ visible: true })
    .click();
  await page.getByRole('button', { name: '+ Crear nuevo espacio' }).click();
  // Ajustes, detrás, tiene un campo con el mismo nombre
  await page.getByRole('dialog').getByLabel('Nombre del espacio').fill('Viajes');
  await page.getByRole('button', { name: 'Crear espacio' }).click();
  await expect(page).toHaveURL('/welcome/categories');

  const ask = async () => {
    await page.goto('/settings');
    await page.getByRole('link', { name: 'Eliminar Viajes' }).click();
    await page.getByLabel('Tu contraseña').fill(PASSWORD);
    await page.getByRole('button', { name: 'Eliminar el espacio' }).click();
    await expect(page).toHaveURL('/settings');
  };
  await ask();
  await page.getByRole('button', { name: 'Conservar el espacio' }).click();
  await expect(page.getByText('«Viajes» se queda. No se borró nada.')).toBeVisible();
  await ask();
  hurry(
    `UPDATE workspaces w SET deletion_at = now() FROM users u WHERE u.email = '${email}' AND w.name = 'Viajes' AND w.deletion_at IS NOT NULL AND EXISTS (SELECT 1 FROM memberships m WHERE m.workspace_id = w.id AND m.user_id = u.id)`,
  );
  await expect(async () => {
    await page.goto('/settings');
    await expect(page.getByText('Es tu único espacio')).toBeVisible({ timeout: 1000 });
    // Si el espacio desaparece con la página abierta, la app pasa al otro y va a su Resumen: se vuelve a entrar
    await expect(page.getByText('Espacio: Mis finanzas', { exact: true })).toBeVisible({
      timeout: 1000,
    });
  }).toPass({ timeout: 40_000 });
});

async function createSpace(page: Page, name: string): Promise<void> {
  await page.goto('/settings');
  await page
    .getByRole('button', { name: /Espacio/ })
    .filter({ visible: true })
    .click();
  await page.getByRole('button', { name: '+ Crear nuevo espacio' }).click();
  await page.getByRole('dialog').getByLabel('Nombre del espacio').fill(name);
  await page.getByRole('button', { name: 'Crear espacio' }).click();
  await expect(page).toHaveURL('/welcome/categories');
}

test('pasar los espacios a alguien de fuera: uno al aceptar y los demás al eliminar la cuenta', async ({
  browser,
  page,
}) => {
  const owner = await register(page, newEmail(), 'Rosa');
  await page.goto(await linkFor(owner, 'verify-email'));
  await expect(page.getByRole('heading', { name: 'Correo confirmado' })).toBeVisible();
  await createSpace(page, 'Viajes');

  const guest = await register(await (await browser.newContext()).newPage(), newEmail(), 'Tomás');
  const tomas = await (await browser.newContext()).newPage();
  await tomas.goto('/login');
  await login(tomas, guest, PASSWORD);
  await expect(tomas).toHaveURL('/summary');
  await tomas.goto(await linkFor(guest, 'verify-email'));
  await expect(tomas.getByRole('heading', { name: 'Correo confirmado' })).toBeVisible();

  // «Viajes», en cuanto acepte
  await page.goto('/settings');
  await page.getByRole('link', { name: 'Eliminar Viajes' }).click();
  await page.getByRole('radio', { name: 'Pasarlo a alguien de fuera' }).check();
  await page.getByLabel('Correo de la persona').fill(guest);
  await page.getByLabel('Tu contraseña').fill(PASSWORD);
  await page.getByRole('button', { name: 'Enviar la invitación' }).click();
  await tomas.goto(await page.getByLabel(/^Comparte este enlace/).inputValue());
  await tomas.getByRole('button', { name: 'Aceptar invitación' }).click();
  await expect(tomas.getByText('«Viajes» ahora es tuyo.')).toBeVisible();

  // «Mis finanzas» y «Casa», con una sola invitación, el día en que se elimina la cuenta de Rosa
  await createSpace(page, 'Casa');
  await page.goto('/settings/delete-account');
  await page.getByLabel('Correo de la nueva persona dueña').fill(guest);
  await page.getByRole('button', { name: 'Pasarle todos' }).click();
  await page.getByLabel('Tu contraseña').fill(PASSWORD);
  await page.getByRole('button', { name: 'Eliminar mi cuenta' }).click();
  await expect(page).toHaveURL('/login');
  await login(page, owner, PASSWORD);
  await expect(page.getByText('Invitaste a alguien a quedarse con')).toHaveCount(2);
  await tomas.goto(await linkFor(guest, 'invitations'));
  await expect(tomas.getByText('Entrarás como editor y serán tuyos el')).toBeVisible();
  await tomas.getByRole('button', { name: 'Aceptar invitación' }).click();
  await expect(tomas).toHaveURL('/summary');
  await page.reload();
  await expect(page.getByRole('radio', { name: 'Pasarlo a Tomás' })).toHaveCount(2);
  await expect(page.getByText('Invitaste a alguien')).toHaveCount(0);
  letTimePass(owner);
  await expect(async () => {
    // Aquí salen todos los que ya son suyos: el que tenía, «Viajes» y los dos de Rosa
    await tomas.goto('/settings/delete-account');
    await expect(tomas.getByRole('group')).toHaveCount(4, { timeout: 2000 });
  }).toPass({ timeout: 40_000 });
  await expect(tomas.getByRole('group', { name: '«Casa»' })).toBeVisible();
});
