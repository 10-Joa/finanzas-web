import { Page, expect, test } from '@playwright/test';
import { PERSON, TOKENS, api, expectSound, ok, problem, signedIn } from './support';

const title = (page: Page, name: string) => page.getByRole('heading', { name });
const savedToken = (page: Page) =>
  page.evaluate(() => localStorage.getItem('finanzas.refresh-token'));

for (const [path, heading] of [
  ['/login', 'Finanzas'],
  ['/register', 'Crear cuenta'],
  ['/forgot-password', 'Recuperar contraseña'],
  ['/reset-password#token=abc', 'Nueva contraseña'],
  ['/reset-password', 'Este enlace ya no sirve'],
  ['/unavailable', 'No pudimos conectar'],
]) {
  test(`${path}: accesible y a la medida, también con errores`, async ({ page }) => {
    await api(page);
    await page.goto(path);
    await expect(title(page, heading)).toBeVisible();
    await expectSound(page);
    const submit = page.locator('button[type=submit]');
    if ((await submit.count()) > 0) {
      await submit.click();
      await expect(page.locator('input').first()).toBeFocused();
      await expect(page.locator('[aria-invalid=true]').first()).toBeVisible();
      await expectSound(page);
    }
  });
}

test('sin sesión lleva a Entrar y, al entrar, a donde se iba', async ({ page }) => {
  await api(page, { 'POST /auth/login': ok(TOKENS) });
  await page.goto('/projects');
  await expect(page).toHaveURL('/login?returnUrl=%2Fprojects');
  await page.getByLabel('Correo').fill(' ana@correo.com ');
  await page.getByLabel('Contraseña').fill('MiClave2026');
  const request = page.waitForRequest('**/auth/login');
  await page.keyboard.press('Enter');
  expect((await request).postDataJSON()).toEqual({
    email: 'ana@correo.com',
    password: 'MiClave2026',
  });
  await expect(page).toHaveURL('/projects');

  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Proyectos' })).toBeVisible();
});

test('una contraseña incorrecta lo dice; demasiados intentos, cuánto esperar', async ({ page }) => {
  await api(page, {
    'POST /auth/login': problem(401, 'AUTH_INVALID_CREDENTIALS', 'Correo o contraseña incorrectos'),
  });
  await page.goto('/login');
  await page.getByLabel('Correo').fill('ana@correo.com');
  await page.getByLabel('Contraseña').fill('otra');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('alert')).toHaveText('Correo o contraseña incorrectos');

  await page.unrouteAll();
  await api(page, {
    'POST /auth/login': problem(429, 'AUTH_TOO_MANY_ATTEMPTS', 'Demasiados intentos', {
      'retry-after': '125',
    }),
  });
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('alert')).toHaveText('Demasiados intentos');
  await expect(page.getByRole('button', { name: /^Espera 2:0/ })).toBeVisible();
  await expectSound(page);
});

test('crear cuenta entra directamente y toca crear el primer espacio', async ({ page }) => {
  await api(page, { 'POST /auth/register': ok(TOKENS, 201), 'GET /workspaces': ok([]) });
  await page.goto('/login');
  await page.getByRole('link', { name: 'Crear cuenta' }).click();
  await page.getByLabel('Tu nombre').fill('Ana');
  await page.getByLabel('Correo').fill('ana@correo.com');
  await page.getByLabel('Contraseña (mínimo 8 caracteres)').fill('MiClave2026');
  await page.getByLabel('Repetir contraseña').fill('MiClave2026');
  const request = page.waitForRequest('**/auth/register');
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  // Nada se crea sin preguntar
  expect((await request).postDataJSON()).toEqual({
    name: 'Ana',
    email: 'ana@correo.com',
    password: 'MiClave2026',
    createWorkspace: false,
  });
  await expect(page).toHaveURL('/welcome');
});

test('recuperar la contraseña y pedir otro enlace', async ({ page }) => {
  await api(page, { 'POST /auth/forgot-password': (route) => route.fulfill({ status: 202 }) });
  await page.goto('/forgot-password');
  await page.getByLabel('Correo').fill('ana@correo.com');
  await page.getByRole('button', { name: 'Enviar enlace' }).click();
  await expect(title(page, 'Revisa tu correo')).toBeVisible();
  await expect(page.getByText('Caduca en 15 minutos')).toBeVisible();
  await expectSound(page);
  const again = page.waitForRequest('**/auth/forgot-password');
  await page.getByRole('button', { name: 'Reenviar enlace' }).click();
  expect((await again).postDataJSON()).toEqual({ email: 'ana@correo.com' });
  await expect(page.getByText('Pedimos otro enlace')).toBeVisible();
});

test('la contraseña nueva: el token no se queda en la dirección', async ({ page }) => {
  await api(page, { 'POST /auth/reset-password': ok() });
  await page.goto('/reset-password#token=secreto');
  await expect(page).toHaveURL('/reset-password');
  await page.getByLabel('Nueva contraseña').fill('OtraClave2026');
  await page.getByLabel('Repetir contraseña').fill('OtraClave2026');
  const request = page.waitForRequest('**/auth/reset-password');
  await page.getByRole('button', { name: 'Guardar contraseña' }).click();
  expect((await request).postDataJSON()).toEqual({
    token: 'secreto',
    newPassword: 'OtraClave2026',
  });
  await expect(page).toHaveURL('/login');
  await expect(page.getByText('Contraseña guardada')).toBeVisible();
});

test('restablecerla con la sesión de otra cuenta abierta también cierra esa en el servidor', async ({
  page,
}) => {
  await signedIn(page, { 'POST /auth/reset-password': ok(), 'POST /auth/logout': ok() });
  await page.goto('/reset-password#token=secreto');
  await page.getByLabel('Nueva contraseña').fill('OtraClave2026');
  await page.getByLabel('Repetir contraseña').fill('OtraClave2026');
  const request = page.waitForRequest('**/auth/logout');
  await page.getByRole('button', { name: 'Guardar contraseña' }).click();
  expect((await request).postDataJSON()).toEqual({ refreshToken: 'r' });
  await expect(page).toHaveURL('/login');
  expect(await page.evaluate(() => localStorage.getItem('finanzas.refresh-token'))).toBeNull();
});

test('un enlace vencido ofrece pedir otro', async ({ page }) => {
  await api(page, {
    'POST /auth/reset-password': problem(404, 'TOKEN_INVALID_OR_EXPIRED', 'No sirve'),
  });
  await page.goto('/reset-password#token=viejo');
  await page.getByLabel('Nueva contraseña').fill('OtraClave2026');
  await page.getByLabel('Repetir contraseña').fill('OtraClave2026');
  await page.getByRole('button', { name: 'Guardar contraseña' }).click();
  await page.getByRole('link', { name: 'Pedir otro enlace' }).click();
  await expect(title(page, 'Recuperar contraseña')).toBeVisible();
});

test('cambiar la contraseña: el foco no sale del diálogo y la sesión sigue', async ({ page }) => {
  await signedIn(page, {
    'POST /auth/change-password': problem(
      422,
      'CURRENT_PASSWORD_INCORRECT',
      'La contraseña actual no coincide',
    ),
    'POST /auth/login': ok({ ...TOKENS, refreshToken: 'r2' }),
  });
  await page.goto('/settings');
  await expect(page.getByRole('region', { name: 'Tu cuenta' })).toContainText(PERSON.email);
  const open = page.getByRole('button', { name: 'Cambiar contraseña' });
  // Con el teclado: Safari no pone el foco en un botón al tocarlo
  await open.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Cambiar contraseña' });
  const current = dialog.getByLabel('Contraseña actual');
  await expect(current).toBeFocused();
  await expectSound(page);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(open).toBeFocused();

  await open.click();
  await current.fill('mala');
  await dialog.getByLabel('Nueva contraseña (mínimo 8)').fill('OtraClave2026');
  await dialog.getByLabel('Repetir nueva contraseña').fill('OtraClave2026');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog.getByText('La contraseña actual no coincide')).toBeVisible();
  await expect(current).toBeFocused();

  await page.route('**/auth/change-password', ok());
  await current.fill('MiClave2026');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText('Contraseña cambiada.')).toBeVisible();
  await expect(page).toHaveURL('/settings');
  expect(await savedToken(page)).toBe('r2');
});

test('cambiar el nombre lo cambia en todas las pestañas', async ({ context }) => {
  const [page, other] = [await context.newPage(), await context.newPage()];
  let sent: unknown;
  for (const one of [page, other]) {
    await signedIn(one, {
      'PUT /me': (route) => {
        sent = route.request().postDataJSON();
        return ok({ ...PERSON, name: 'Ana Torres' })(route);
      },
    });
    await one.goto('/settings');
  }
  await page.getByRole('button', { name: 'Cambiar nombre' }).click();
  const dialog = page.getByRole('dialog', { name: 'Cambiar nombre' });
  const name = dialog.getByLabel('Tu nombre');
  await expect(name).toBeFocused();
  await expect(name).toHaveValue('Ana');
  await expectSound(page);
  await name.fill('  ');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog.getByText('Escribe tu nombre.')).toBeVisible();
  expect(sent).toBeUndefined();
  await name.fill(' Ana Torres ');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog).toHaveCount(0);
  expect(sent).toEqual({ name: 'Ana Torres' });
  for (const one of [page, other]) {
    await expect(one.getByRole('region', { name: 'Tu cuenta' })).toContainText('Ana Torres');
  }
});

test('cerrar sesión en una pestaña la cierra en las demás', async ({ context }) => {
  const [first, second] = [await context.newPage(), await context.newPage()];
  for (const page of [first, second]) {
    await signedIn(page, { 'POST /auth/logout': ok() });
  }
  // En el celular está en «Más»; desde la tablet, al final del menú, en todas las páginas
  await first.goto((first.viewportSize()?.width ?? 0) < 768 ? '/more' : '/summary');
  await expectSound(first);
  await second.goto('/settings');
  await second.getByRole('button', { name: 'Cambiar contraseña' }).click();
  await first.getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(first).toHaveURL('/login');
  await expect(second).toHaveURL('/login');
  await expect(second.getByRole('dialog')).toBeHidden();
  await expect(second.getByText('Tu sesión terminó')).toBeHidden();
  expect(await savedToken(second)).toBeNull();
});

test('la cerró la persona, aunque la otra pestaña tarde en ver que se borró', async ({
  context,
}) => {
  const [first, second] = [await context.newPage(), await context.newPage()];
  for (const page of [first, second]) {
    await signedIn(page, { 'POST /auth/logout': ok() });
  }
  // Safari puede tardar un instante en pasar a una pestaña lo que otra borró: la primera lectura aún trae el token
  await second.addInitScript(() => {
    // eslint-disable-next-line @typescript-eslint/unbound-method -- se llama con `call`
    const read = Storage.prototype.getItem;
    let late = true;
    Storage.prototype.getItem = function (key) {
      const value = read.call(this, key);
      if (key === 'finanzas.refresh-token' && value === null && late) {
        late = false;
        return 'r';
      }
      return value;
    };
  });
  await first.goto((first.viewportSize()?.width ?? 0) < 768 ? '/more' : '/summary');
  await second.goto('/settings');
  await expect(second.getByRole('heading', { level: 1 })).toBeVisible();
  await first.getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(second).toHaveURL('/login');
  await expect(second.getByText('Tu sesión terminó')).toBeHidden();
});

test('si el servidor la cerró, lo explica', async ({ page }) => {
  await signedIn(page, {
    'POST /auth/refresh': problem(401, 'AUTH_REFRESH_INVALID', 'No sirve'),
  });
  await page.goto('/week');
  await expect(page).toHaveURL('/login?returnUrl=%2Fweek');
  await expect(page.getByText('Tu sesión terminó')).toBeVisible();
  expect(await savedToken(page)).toBeNull();
});

test('sin conexión conserva la sesión y se puede reintentar', async ({ page }) => {
  await signedIn(page, { 'POST /auth/refresh': problem(500, 'INTERNAL_ERROR', 'x') });
  await page.goto('/week');
  await expect(title(page, 'No pudimos conectar')).toBeVisible();
  await expect(page).toHaveURL('/week');
  await page.route('**/auth/refresh', ok(TOKENS));
  await page.getByRole('button', { name: 'Reintentar' }).click();
  await expect(title(page, 'Semana')).toBeVisible();
});
