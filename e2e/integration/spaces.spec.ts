import { expect, test } from '@playwright/test';
import { PASSWORD, linkFor, login, newEmail, register } from './support';

test('de cuenta nueva a compartir un espacio, y salir de él', async ({
  browser,
  context,
  page,
}) => {
  // La dueña configura su espacio con su primera cuenta
  const owner = newEmail();
  await page.goto('/register');
  await page.getByLabel('Nombre').fill('Ana Torres');
  await page.getByLabel('Correo').fill(owner);
  await page.getByLabel('Contraseña (mínimo 8 caracteres)').fill(PASSWORD);
  await page.getByLabel('Repetir contraseña').fill(PASSWORD);
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await page.getByLabel('Nombre del espacio').fill('Hogar');
  await page.getByLabel('Moneda base').selectOption('USD');
  await page.getByRole('radio', { name: 'Al comprar' }).check();
  await page.getByLabel(/^Tu primera cuenta/).fill('Mi banco');
  await page.getByLabel('Tipo de cuenta').selectOption('SAVINGS');
  await page.getByLabel('Saldo inicial (USD)').fill('1,500.50');
  const created = page.waitForResponse('**/api/v1/accounts');
  await page.getByRole('button', { name: 'Continuar' }).click();
  expect(await (await created).json()).toMatchObject({
    name: 'Mi banco',
    type: 'SAVINGS',
    currency: 'USD',
    openingBalance: 1500.5,
  });

  // Elige una de ejemplo y escribe la suya: no hay ninguna más
  await page.getByLabel('Transporte').check();
  await page.getByLabel('Otro egreso').fill('Gym');
  await page.getByRole('button', { name: 'Empezar' }).click();
  await expect(page).toHaveURL('/summary');
  await page.goto('/settings/categories');
  await expect(page.getByRole('main').getByRole('heading', { level: 2 })).toHaveText([
    'Gym',
    'Transporte',
  ]);
  await page.getByRole('radio', { name: 'Ingresos' }).check();
  await expect(page.getByText('Aún no hay categorías de este tipo.')).toBeVisible();

  // Confirma el correo desde otra pestaña y esta se entera
  await page.goto('/settings');
  await expect(page.getByText('Para invitar, primero confirma tu correo.')).toBeVisible();
  const mail = await context.newPage();
  await mail.goto(await linkFor(owner, 'verify-email'));
  await expect(mail.getByRole('heading', { name: 'Correo confirmado' })).toBeVisible();
  await expect(mail).toHaveURL('/verify-email');
  await page.getByRole('button', { name: '+ Invitar' }).click();

  // Invita a alguien sin cuenta
  const guest = newEmail();
  await page.getByLabel('Correo de la persona').fill(guest);
  await page.getByRole('button', { name: 'Copiar enlace' }).click();
  const link = await page.getByLabel('Enlace de la invitación').inputValue();
  await page.getByRole('button', { name: 'Listo' }).click();
  await expect(page.getByText(guest)).toBeVisible();

  const guestContext = await browser.newContext();
  const joining = await guestContext.newPage();
  await joining.goto(link);
  await expect(joining).toHaveURL('/invitations');
  await expect(joining.getByRole('heading', { name: 'Únete a Hogar' })).toBeVisible();
  await joining.getByLabel('Nombre').fill('Luis');
  await joining.getByLabel('Contraseña (mínimo 8)').fill(PASSWORD);
  await joining.getByRole('button', { name: 'Crear cuenta y unirme' }).click();
  await expect(joining.getByRole('heading', { name: /^Confirma tu correo para/ })).toBeVisible();

  // Confirma en otra pestaña del mismo navegador y desde ahí entra
  const guestMail = await guestContext.newPage();
  await guestMail.goto(await linkFor(guest, 'verify-email'));
  await expect(guestMail.getByRole('heading', { name: 'Correo confirmado' })).toBeVisible();
  await guestMail.getByRole('button', { name: 'Entrar al espacio compartido' }).click();
  await expect(guestMail.getByText('Ya formas parte de «Hogar».')).toBeVisible();
  await expect(guestMail).toHaveURL('/summary');
  await joining.close();

  // Entra como editor: consulta los ajustes, no los cambia
  await guestMail.goto('/settings');
  await expect(guestMail.getByText('Espacio: Hogar', { exact: true })).toBeVisible();
  await expect(guestMail.getByText('Solo el dueño puede cambiar estos datos.')).toBeVisible();
  await expect(guestMail.getByText('USD (dólar estadounidense)')).toBeVisible();

  // La dueña lo pasa a visualizador y él ya no puede registrar
  await page.reload();
  await page.getByLabel('Rol de Luis').selectOption('VIEWER');
  await expect(page.getByText('Luis ahora es visualizador.')).toBeVisible();
  await guestMail.goto('/transactions/new');
  await expect(guestMail).toHaveURL('/summary');

  // Sale. Nunca tuvo un espacio propio: ahora crea el primero
  await guestMail.goto('/settings');
  await guestMail.getByRole('button', { name: 'Salir del espacio' }).click();
  await guestMail.getByLabel('Tu contraseña').fill(PASSWORD);
  await guestMail.getByRole('dialog').getByRole('button', { name: 'Salir' }).click();
  await expect(guestMail).toHaveURL('/welcome');
  await guestMail.getByLabel('Nombre del espacio').fill('Lo mío');
  await guestMail.getByLabel('Proyectos').uncheck();
  await guestMail.getByRole('button', { name: 'Continuar' }).click();
  await guestMail.getByRole('button', { name: 'Empezar' }).click();
  await expect(guestMail).toHaveURL('/summary');
  await expect(guestMail.getByRole('link', { name: 'Reportes' })).toBeVisible();
  await expect(guestMail.getByRole('link', { name: 'Proyectos' })).toHaveCount(0);
  await guestMail.goto('/settings');
  await expect(guestMail.getByText('Espacio: Lo mío', { exact: true })).toBeVisible();

  // El enlace ya se usó
  const late = await (await browser.newContext()).newPage();
  await late.goto(link);
  await expect(late.getByRole('heading', { name: 'Esta invitación ya no sirve' })).toBeVisible();
});

test('crear otro espacio, cambiar entre ellos y que cada pestaña conserve el suyo', async ({
  context,
  page,
}) => {
  await register(page);
  await page.goto('/settings');
  await page.getByRole('button', { name: /^Espacio:/ }).click();
  await page.getByRole('button', { name: '+ Crear nuevo espacio' }).click();
  await page.getByRole('dialog').getByLabel('Nombre del espacio').fill('Negocio');
  await page.getByRole('button', { name: 'Crear espacio' }).click();
  await expect(page.getByText('Ya estás en «Negocio».')).toBeVisible();
  // Cierra la página sin elegir: el espacio empieza sin ninguna
  await expect(page).toHaveURL('/welcome/categories');
  await page.goto('/settings/categories');
  await expect(page.getByText('Aún no hay categorías de este tipo.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Elegir entre ejemplos' })).toBeVisible();

  const other = await context.newPage();
  await other.goto('/settings');
  await expect(other.getByText('Espacio: Negocio', { exact: true })).toBeVisible();
  await other.getByRole('button', { name: /^Espacio:/ }).click();
  await other.getByRole('button', { name: 'Cambiar a Mis finanzas' }).click();
  await expect(other).toHaveURL('/summary');
  await page.goto('/settings');
  await expect(page.getByText('Espacio: Negocio', { exact: true })).toBeVisible();
  await other.goto('/settings');
  await expect(other.getByText('Espacio: Mis finanzas', { exact: true })).toBeVisible();

  // Los ajustes y los módulos se conservan
  await page.getByLabel('La semana empieza').selectOption('SUNDAY');
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(page.getByText('Cambios guardados.')).toBeVisible();
  const saved = page.waitForResponse('**/settings');
  await page.getByLabel('Cuotas').uncheck();
  await saved;
  await page.goto('/installments');
  await expect(page).toHaveURL('/summary');
  await page.goto('/settings');
  await expect(page.getByLabel('La semana empieza')).toHaveValue('SUNDAY');
  await expect(page.getByLabel('Cuotas')).not.toBeChecked();
});

test('una sesión cerrada desde otro equipo deja de servir', async ({ browser, page }) => {
  const email = await register(page);
  const other = await (await browser.newContext()).newPage();
  await other.goto('/login');
  await login(other, email, PASSWORD);
  await expect(other).toHaveURL('/summary');

  await page.goto('/settings');
  await expect(page.getByText('Esta sesión')).toHaveCount(1);
  await page.getByRole('button', { name: 'Cerrar las demás' }).click();
  await expect(page.getByRole('button', { name: 'Cerrar las demás' })).toBeHidden();
  await other.goto('/settings');
  await expect(other).toHaveURL('/login?returnUrl=%2Fsettings');
});
