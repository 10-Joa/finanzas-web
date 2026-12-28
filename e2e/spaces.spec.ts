import { Page, Route, expect, test } from '@playwright/test';
import {
  PERSON,
  SESSION,
  TOKENS,
  WORKSPACE,
  api,
  expectSound,
  ok,
  problem,
  signedIn,
} from './support';

const title = (page: Page, name: string) => page.getByRole('heading', { name });
const NEW_PERSON = { ...PERSON, emailVerified: false };
const NEW_TOKENS = { ...TOKENS, user: NEW_PERSON };
const HOME = { ...WORKSPACE, id: 'w-2', name: 'Hogar', role: 'EDITOR', baseCurrency: 'USD' };
const IN_THREE_DAYS = new Date(Date.now() + 3.5 * 86_400_000).toISOString();
const INVITATION = {
  workspaceName: 'Hogar',
  invitedBy: 'Luis',
  role: 'EDITOR',
  email: PERSON.email,
  hasAccount: true,
  expiresAt: IN_THREE_DAYS,
};
const MEMBERS = [
  { userId: PERSON.id, name: PERSON.name, email: PERSON.email, role: 'OWNER' },
  { userId: 'p-2', name: 'Luis', email: 'luis@correo.com', role: 'EDITOR' },
];
const OTHER_SESSION = {
  ...SESSION,
  id: 's-2',
  current: false,
  device: 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) Version/19.0 Safari/604.1',
};
const PENDING = {
  id: 'i-1',
  email: 'una.persona.con.un.correo.muy.largo@correo-de-ejemplo.com',
  role: 'VIEWER',
  expiresAt: IN_THREE_DAYS,
};
const FULL = {
  'GET /workspaces': ok([WORKSPACE, HOME]),
  'GET /workspaces/w-1/members': ok(MEMBERS),
  'GET /workspaces/w-1/invitations': ok([PENDING]),
  'GET /me/sessions': ok([OTHER_SESSION, SESSION]),
};
const switcher = (page: Page) => page.getByRole('button', { name: /^Espacio:/ });

test('el primer espacio: nombre, secciones y la primera cuenta, sin crearlo dos veces', async ({
  page,
}) => {
  await signedIn(page, {
    'GET /workspaces': ok([]),
    'POST /workspaces': ok({ ...WORKSPACE, name: 'Hogar' }, 201),
    'PUT /workspaces/w-1/settings': ok({ ...WORKSPACE, name: 'Hogar' }),
    'POST /accounts': problem(422, 'ACCOUNT_NAME_TAKEN', 'Ya existe una cuenta con ese nombre'),
  });
  await page.goto('/week');
  await expect(page).toHaveURL('/welcome?returnUrl=%2Fweek');
  await expect(title(page, 'Crea tu primer espacio')).toBeVisible();
  await expect(page.getByLabel('Nombre del espacio')).toHaveValue('');
  await expect(page.getByLabel('Saldo inicial')).toBeHidden();
  await expectSound(page);

  await page.getByLabel('Nombre del espacio').fill(' Hogar ');
  await page.getByLabel('Zona horaria').selectOption('America/Lima');
  await page.getByLabel('Moneda base').selectOption('PEN');
  await page.getByLabel('Proyectos').uncheck();
  await page.getByLabel('Cuotas').uncheck();
  await page.getByRole('radio', { name: 'Al comprar' }).check();
  await page.getByLabel(/^Tu primera cuenta/).fill('Efectivo');
  await page.getByLabel('Saldo inicial (PEN)').fill('mil');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByText('Escribe un monto como 1,500.00.')).toBeVisible();
  await expectSound(page);

  await page.getByLabel('Saldo inicial (PEN)').fill('1,500.50');
  const [space, account] = [
    page.waitForRequest(
      (request) => request.url().endsWith('/workspaces') && request.method() === 'POST',
    ),
    page.waitForRequest('**/accounts'),
  ];
  await page.getByRole('button', { name: 'Continuar' }).click();
  expect((await space).postDataJSON()).toEqual({
    name: 'Hogar',
    baseCurrency: 'PEN',
    timezone: 'America/Lima',
    cardAccountingMode: 'ON_PURCHASE',
    enabledModules: ['SAVINGS', 'REPORTS'],
  });
  expect((await account).postDataJSON()).toEqual({
    name: 'Efectivo',
    type: 'CASH',
    currency: 'PEN',
    openingBalance: 1500.5,
  });
  await expect(page.getByText('Ya existe una cuenta con ese nombre')).toBeVisible();

  await expect(page.getByLabel(/^Tu primera cuenta/)).toBeFocused();
  await page.route('**/api/v1/accounts', ok({}, 201));
  await page.getByLabel(/^Tu primera cuenta/).fill('Mi efectivo');
  const again = page.waitForRequest('**/w-1/settings');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await again; // El espacio ya existía: se guarda en él
  await expect(page).toHaveURL('/welcome/categories?returnUrl=%2Fweek');
});

test('la primera cuenta es opcional', async ({ page }) => {
  await signedIn(page, {
    'GET /workspaces': ok([]),
    'POST /workspaces': ok(WORKSPACE, 201),
    'POST /auth/logout': ok(),
  });
  await page.goto('/summary');
  await expect(page).toHaveURL('/welcome');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByText('Escribe el nombre del espacio.')).toBeVisible();
  await page.getByLabel('Nombre del espacio').fill('Mis finanzas');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page).toHaveURL('/welcome/categories');
});

test('sin ningún espacio se puede cerrar la sesión; con uno, no se crea el primero', async ({
  page,
}) => {
  await signedIn(page, { 'POST /auth/logout': ok() });
  await page.goto('/welcome');
  await expect(page).toHaveURL('/summary');
  await page.route('**/api/v1/workspaces', ok([]));
  await page.goto('/welcome');
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(page).toHaveURL('/login');
});

test('quien sale de su único espacio crea el suyo', async ({ page }) => {
  await signedIn(page, {
    'GET /workspaces': ok([HOME]),
    'GET /workspaces/w-2/members': ok(MEMBERS),
    'POST /workspaces/w-2/leave': ok(),
  });
  await page.goto('/settings');
  await page.getByRole('button', { name: 'Salir del espacio' }).click();
  await page.getByLabel('Tu contraseña').fill('MiClave2026');
  await page.getByRole('dialog').getByRole('button', { name: 'Salir' }).click();
  await expect(page).toHaveURL('/welcome');
  await expect(title(page, 'Crea tu primer espacio')).toBeVisible();
});

const example = (name: string, kind = 'EXPENSE') => ({ id: name, name, kind, archived: false });
const start = (page: Page) => page.getByRole('button', { name: 'Empezar' });

test('las primeras categorías: se crean solo las elegidas y las propias', async ({ page }) => {
  let saved: ReturnType<typeof example>[] = [];
  const created: unknown[] = [];
  let failures = 1;
  await signedIn(page, {
    'GET /categories': (route) => ok(saved)(route),
    'POST /categories': async (route) => {
      const body = route.request().postDataJSON() as { name: string; kind: string };
      if (body.name === 'Alquiler' && failures-- > 0) {
        return problem(500, 'INTERNAL_ERROR', 'x')(route);
      }
      created.push(body);
      saved = [...saved, example(body.name, body.kind)];
      return ok(saved.at(-1), 201)(route);
    },
  });
  await page.goto('/welcome/categories?returnUrl=/week');
  await expect(title(page, 'Elige tus categorías')).toBeVisible();
  await expect(page.getByRole('checkbox')).toHaveCount(14);
  await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(0);
  await expectSound(page);

  // La que ya está en la lista se marca, no se repite
  const own = page.getByLabel('Otro egreso');
  await own.fill('comida');
  await own.press('Enter');
  await expect(page.getByLabel('Comida')).toBeChecked();
  await expect(page.getByRole('checkbox')).toHaveCount(14);
  await own.fill(' Gym ');
  await page.getByRole('button', { name: 'Añadir a Egresos' }).click();
  await expect(page.getByLabel('Gym')).toBeChecked();
  await expect(own).toHaveValue('');
  await expect(page.getByText('2 elegidas.')).toBeVisible();
  await expectSound(page);
  // Escrita sin pulsar «Añadir»
  await page.getByLabel('Otro ingreso').fill('Alquiler');
  await start(page).click();

  // Falla a medias: reintentar no repite las creadas
  await expect(page.getByRole('alert').filter({ hasText: 'Algo falló' })).toBeVisible();
  await start(page).click();
  await expect(page).toHaveURL('/week');
  expect(created).toEqual([
    { name: 'Comida', kind: 'EXPENSE' },
    { name: 'Gym', kind: 'EXPENSE' },
    { name: 'Alquiler', kind: 'INCOME' },
  ]);
});

test('elegir categorías es opcional, y se puede volver desde Ajustes', async ({ page }) => {
  // Sin respuesta para crear: si lo intentara, la prueba fallaría
  await signedIn(page);
  await page.goto('/welcome/categories');
  await start(page).click();
  await expect(page).toHaveURL('/summary');
  await page.goto('/settings/categories');
  await expectSound(page);
  await page.getByRole('link', { name: 'Elegir entre ejemplos' }).click();
  await expect(title(page, 'Elige tus categorías')).toBeVisible();
  await start(page).click();
  await expect(page).toHaveURL('/settings/categories');
});

test('con categorías ya creadas, lleva a ordenarlas en Ajustes', async ({ page }) => {
  await signedIn(page, { 'GET /categories': ok([example('Gym')]) });
  await page.goto('/welcome/categories');
  await expect(page).toHaveURL('/settings/categories');
});

test('ajustes con todo: accesible y a la medida', async ({ page }) => {
  await signedIn(page, FULL);
  await page.goto('/settings');
  await expect(page.getByText(PENDING.email)).toBeVisible();
  await expect(page.getByText('Visualizador · Vence en 3 días')).toBeVisible();
  await expect(page.getByText('Safari en iPhone')).toBeVisible();
  await expectSound(page);
});

test('un visualizador consulta los ajustes, sin botones para cambiarlos', async ({ page }) => {
  await signedIn(page, {
    ...FULL,
    'GET /workspaces': ok([{ ...WORKSPACE, role: 'VIEWER' }]),
  });
  await page.goto('/settings');
  await expect(page.getByText('Solo el dueño puede cambiar estos datos.')).toBeVisible();
  await expect(page.getByText('PEN (sol peruano)')).toBeVisible();
  await expect(page.getByRole('button', { name: /Invitar|Quitar|Anular|Guardar/ })).toHaveCount(0);
  await expect(page.getByLabel('Proyectos')).toBeDisabled();
  await expectSound(page);
});

test('guardar el espacio envía solo lo que cambió', async ({ page }) => {
  await signedIn(page, {
    'PUT /workspaces/w-1/settings': ok({ ...WORKSPACE, baseCurrency: 'USD' }),
  });
  await page.goto('/settings');
  await expect(page.getByText('no se convierten')).toBeHidden();
  await page.getByLabel('Moneda base').selectOption('USD');
  await expect(page.getByText('no se convierten')).toBeVisible();
  const request = page.waitForRequest('**/settings');
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  expect((await request).postDataJSON()).toEqual({ baseCurrency: 'USD' });
  await expect(page.getByText('Cambios guardados.')).toBeVisible();
});

test('apagar un módulo lo quita del menú; si falla, vuelve a marcarse', async ({ page }, info) => {
  await signedIn(page, {
    'PUT /workspaces/w-1/settings': ok({ ...WORKSPACE, enabledModules: ['SAVINGS', 'REPORTS'] }),
  });
  await page.goto('/settings');
  const request = page.waitForRequest('**/settings');
  await page.getByLabel('Proyectos').uncheck();
  expect((await request).postDataJSON()).toEqual({
    enabledModules: ['INSTALLMENTS', 'SAVINGS', 'REPORTS'],
  });
  if (!info.project.name.startsWith('movil')) {
    await expect(page.getByRole('link', { name: 'Proyectos' })).toBeHidden();
  }
  await page.route('**/settings', problem(500, 'INTERNAL_ERROR', 'x'));
  // `click` y no `uncheck`: el fallo puede volver a marcarla antes de que Playwright mire
  await page.getByLabel('Reportes y presupuestos').click();
  await expect(page.getByRole('alert').filter({ hasText: 'Algo falló' })).toBeVisible();
  await expect(page.getByLabel('Reportes y presupuestos')).toBeChecked();

  await page.goto('/projects');
  await expect(page.getByRole('heading', { level: 1, name: 'Proyectos' })).toBeVisible(); // Al recargar, el servidor simulado lo tiene activo
});

test('una sección apagada o que no se puede editar lleva al Resumen', async ({ page }) => {
  await signedIn(page, {
    'GET /workspaces': ok([{ ...WORKSPACE, role: 'VIEWER', enabledModules: [] }]),
  });
  await page.goto('/projects');
  await expect(page).toHaveURL('/summary');
  await expect(page.getByText('Este espacio no usa Proyectos')).toBeVisible();
  await page.goto('/transactions/new');
  await expect(page).toHaveURL('/summary');
});

test('al crear un espacio, la moneda sigue a la zona hasta que se elige a mano', async ({
  page,
}) => {
  await signedIn(page, FULL);
  await page.goto('/settings');
  await switcher(page).click();
  await page.getByRole('button', { name: '+ Crear nuevo espacio' }).click();
  const dialog = page.getByRole('dialog');
  const zone = dialog.getByLabel('Zona horaria');
  const currency = dialog.getByLabel('Moneda base');
  await zone.selectOption('Europe/Madrid');
  await expect(currency).toHaveValue('EUR');
  await expect(dialog.getByText('También cambiamos la moneda base a EUR')).toBeVisible();
  await zone.selectOption('America/Lima');
  await expect(currency).toHaveValue('PEN');
  await expectSound(page);
  await currency.selectOption('CLP');
  await zone.selectOption('America/New_York');
  await expect(currency).toHaveValue('CLP');
});

test('en Ajustes, cambiar la zona no toca la moneda', async ({ page }) => {
  await signedIn(page, FULL);
  await page.goto('/settings');
  await page.getByLabel('Zona horaria').selectOption('America/New_York');
  await expect(page.getByLabel('Moneda base')).toHaveValue('PEN');
});

for (const [timezoneId, currency] of [
  ['America/Lima', 'PEN'],
  ['America/Panama', 'USD'],
  ['America/Bogota', 'COP'],
] as const) {
  test.describe(`con el equipo en ${timezoneId}`, () => {
    test.use({ timezoneId });
    test('un espacio nuevo propone esa zona y su moneda', async ({ page }) => {
      await signedIn(page, FULL);
      await page.goto('/settings');
      await switcher(page).click();
      await page.getByRole('button', { name: '+ Crear nuevo espacio' }).click();
      const dialog = page.getByRole('dialog');
      const zone = dialog.getByLabel('Zona horaria');
      await expect(zone).toHaveValue(timezoneId);
      await expect(zone.locator('option:checked')).toHaveText(`${timezoneId} (detectada)`);
      await expect(dialog.getByLabel('Moneda base')).toHaveValue(currency);
    });
  });
}

test('cambiar de espacio, crear otro y recordarlo al recargar', async ({ page }) => {
  await signedIn(page, {
    ...FULL,
    'GET /me/invitations': ok([{ ...INVITATION, workspaceName: 'Viajes' }]),
    'GET /workspaces/w-2/members': ok(MEMBERS),
    'GET /workspaces/w-3/members': ok(MEMBERS),
    'GET /workspaces/w-3/invitations': ok([]),
    'POST /workspaces': ok({ ...WORKSPACE, id: 'w-3', name: 'Negocio' }, 201),
  });
  await page.goto('/settings');
  await switcher(page).click();
  const dialog = page.getByRole('dialog', { name: 'Tus espacios' });
  await expect(dialog.getByText('Editor · USD')).toBeVisible();
  await expect(dialog.getByText('Luis te invitó a «Viajes»')).toBeVisible();
  await expect(dialog.getByText('Vence en 3 días')).toBeVisible();
  await expectSound(page);
  await dialog.getByRole('button', { name: 'Cambiar a Hogar' }).click();
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL('/summary');
  await page.goto('/settings');
  await expect(page.getByText('Espacio: Hogar', { exact: true })).toBeVisible();

  await switcher(page).click();
  await page.getByRole('button', { name: '+ Crear nuevo espacio' }).click();
  await expect(page.getByLabel('Nombre del espacio')).toBeFocused();
  await expectSound(page);
  await page.getByLabel('Nombre del espacio').fill('Negocio');
  const dialogModules = page.getByRole('dialog').getByRole('group', { name: '¿Qué quieres usar?' });
  await dialogModules.getByLabel('Metas de ahorro').uncheck();
  const creation = page.waitForRequest(
    (request) => request.url().endsWith('/workspaces') && request.method() === 'POST',
  );
  await page.getByRole('button', { name: 'Crear espacio' }).click();
  expect((await creation).postDataJSON()).toMatchObject({
    enabledModules: ['INSTALLMENTS', 'PROJECTS', 'REPORTS'],
  });
  await expect(page.getByText('Ya estás en «Negocio».')).toBeVisible();
  await expect(page).toHaveURL('/welcome/categories');
  await expect(page.getByText('Para «Negocio».')).toBeVisible();
  await expect(page.getByRole('dialog')).toBeHidden();
});

test('salir de un espacio pide la contraseña y lleva a otro', async ({ page }) => {
  await signedIn(page, {
    ...FULL,
    'GET /workspaces': ok([HOME, { ...WORKSPACE, name: 'Mis finanzas' }]),
    'GET /workspaces/w-2/members': ok(MEMBERS),
    'POST /workspaces/w-2/leave': (route) =>
      ((route.request().postDataJSON() as { password: string }).password === 'MiClave2026'
        ? ok(undefined, 204)
        : problem(422, 'CURRENT_PASSWORD_INCORRECT', 'La contraseña no coincide'))(route),
  });
  await page.goto('/settings');
  const leave = page.getByRole('button', { name: 'Salir del espacio' });
  await leave.click();
  await expectSound(page);
  await page.getByRole('button', { name: 'Cancelar' }).click();
  await expect(leave).toBeFocused();
  await leave.click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Tu contraseña').fill('otra');
  await dialog.getByRole('button', { name: 'Salir' }).click();
  await expect(dialog.getByText('La contraseña no coincide')).toBeVisible();
  await expect(dialog.getByLabel('Tu contraseña')).toBeFocused();
  await dialog.getByLabel('Tu contraseña').fill('MiClave2026');
  await dialog.getByRole('button', { name: 'Salir' }).click();
  await expect(page).toHaveURL('/summary');
  await expect(page.getByText('Saliste de «Hogar».')).toBeVisible();
  await expect(page.getByRole('dialog')).toBeHidden();
});

test('si lo quitan del espacio, lo dice y sigue en otro', async ({ page }) => {
  await signedIn(page, {
    'GET /workspaces': ok([HOME, WORKSPACE]),
    'GET /workspaces/w-2/members': async (route) => {
      await page.route('**/api/v1/workspaces', ok([WORKSPACE]));
      await problem(403, 'NOT_A_MEMBER', 'No perteneces a ese espacio')(route);
    },
  });
  await page.goto('/settings');
  await expect(page).toHaveURL('/summary');
  await expect(page.getByText('Ya no perteneces a «Hogar».')).toBeVisible();
});

test('si lo quitan de su único espacio estando en el Resumen, le toca crear el suyo', async ({
  page,
}) => {
  await signedIn(page, {
    'GET /workspaces': ok([HOME]),
    'GET /accounts/balances': async (route) => {
      await page.route('**/api/v1/workspaces', ok([]));
      await problem(403, 'NOT_A_MEMBER', 'No perteneces a ese espacio')(route);
    },
  });
  await page.goto('/summary');
  await expect(page).toHaveURL('/welcome');
});

test('cambiar un rol: si falla, vuelve al anterior', async ({ page }) => {
  await signedIn(page, {
    ...FULL,
    'PUT /workspaces/w-1/members/p-2/role': ok({ ...MEMBERS[1], role: 'VIEWER' }),
    'DELETE /workspaces/w-1/members/p-2': ok(),
  });
  await page.goto('/settings');
  const role = page.getByLabel('Rol de Luis');
  await expect(role).toHaveValue('EDITOR');
  const request = page.waitForRequest('**/role');
  await role.selectOption('VIEWER');
  expect((await request).postDataJSON()).toEqual({ role: 'VIEWER' });
  await expect(page.getByText('Luis ahora es visualizador.')).toBeVisible();

  await page.route('**/role', problem(500, 'INTERNAL_ERROR', 'x'));
  await page.route('**/members', ok([MEMBERS[0], { ...MEMBERS[1], role: 'VIEWER' }]));
  await role.selectOption('EDITOR');
  await expect(page.getByRole('alert').filter({ hasText: 'Algo falló' })).toBeVisible();
  await expect(role).toHaveValue('VIEWER');

  await page.route('**/members', ok([MEMBERS[0]]));
  await page.getByRole('button', { name: 'Quitar a Luis' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Quitar' }).click();
  await expect(role).toBeHidden();
});

test('invitar: por correo, copiando el enlace o si el correo no sale', async ({ page }) => {
  const link = 'http://localhost/invitations#token=abc';
  await signedIn(page, {
    ...FULL,
    'POST /workspaces/w-1/invitations': ok({ ...PENDING, link, emailSent: true }, 201),
  });
  await page.goto('/settings');
  const open = page.getByRole('button', { name: '+ Invitar' });
  await open.click();
  const dialog = page.getByRole('dialog', { name: 'Invitar a Mis finanzas' });
  await expectSound(page);
  await dialog.getByLabel('Correo de la persona').fill('eva@correo.com');
  const byEmail = page.waitForRequest('**/invitations');
  await page.keyboard.press('Enter');
  expect((await byEmail).postDataJSON()).toEqual({
    email: 'eva@correo.com',
    role: 'EDITOR',
    sendEmail: true,
  });
  await expect(page.getByText('Invitación enviada a eva@correo.com.')).toBeVisible();
  await expect(dialog).toBeHidden();

  await page.route('**/w-1/invitations', (route) =>
    route.request().method() === 'POST'
      ? ok({ ...PENDING, link, emailSent: false }, 201)(route)
      : route.fallback(),
  );
  await open.click();
  await dialog.getByLabel('Correo de la persona').fill('eva@correo.com');
  await dialog.getByLabel('Rol').selectOption('VIEWER');
  const byLink = page.waitForRequest(
    (request) => request.method() === 'POST' && request.url().endsWith('/invitations'),
  );
  await dialog.getByRole('button', { name: 'Copiar enlace' }).click();
  expect((await byLink).postDataJSON()).toEqual({
    email: 'eva@correo.com',
    role: 'VIEWER',
    sendEmail: false,
  });
  await expect(dialog.getByLabel('Enlace de la invitación')).toHaveValue(link);
  const message = await dialog.getByRole('link', { name: 'Abrir WhatsApp' }).getAttribute('href');
  expect(message).toContain('https://wa.me/?text=');
  expect(decodeURIComponent(message ?? '')).toContain(link);
  await expectSound(page);
  await dialog.getByRole('button', { name: 'Listo' }).click();

  await open.click();
  await dialog.getByLabel('Correo de la persona').fill('eva@correo.com');
  await dialog.getByRole('button', { name: 'Enviar por correo' }).click();
  await expect(dialog.getByText('no pudimos enviar el correo')).toBeVisible();
});

test('cerrar las demás sesiones', async ({ page }) => {
  await signedIn(page, { ...FULL, 'DELETE /me/sessions': ok() });
  await page.goto('/settings');
  await expect(page.getByText('Safari en iPhone')).toBeVisible();
  await page.route('**/me/sessions', (route) =>
    route.request().method() === 'GET' ? ok([SESSION])(route) : route.fallback(),
  );
  await page.getByRole('button', { name: 'Cerrar las demás' }).click();
  await expect(page.getByText('Cerraste las demás sesiones.')).toBeVisible();
  await expect(page.getByText('Safari en iPhone')).toBeHidden();
});

test('sin confirmar el correo hay una franja para reenviarlo', async ({ page }) => {
  await signedIn(page, {
    ...FULL,
    'POST /auth/refresh': ok(NEW_TOKENS),
    'POST /auth/resend-verification': ok({ emailSent: true }),
    'GET /me': ok(PERSON),
  });
  await page.goto('/settings');
  const notice = page.getByRole('complementary', { name: 'Confirma tu correo' });
  await expect(notice).toBeVisible();
  await expect(page.getByRole('button', { name: '+ Invitar' })).toBeHidden();
  await expectSound(page);
  await notice.getByRole('button', { name: 'Reenviar correo' }).click();
  await expect(notice.getByText(`Te enviamos otro enlace a ${PERSON.email}.`)).toBeVisible();

  // Lo confirmó en el celular y vuelve a esta pestaña
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(notice).toBeHidden();
  await expect(page.getByRole('button', { name: '+ Invitar' })).toBeVisible();
});

test('confirmar el correo pide entrar y el token no pasa por la dirección', async ({ page }) => {
  await api(page, { 'POST /auth/login': ok(NEW_TOKENS), 'POST /auth/verify-email': ok() });
  await page.goto('/verify-email#token=secreto');
  await expect(page).toHaveURL('/login?returnUrl=%2Fverify-email');
  await expect(page.getByText('Entra para confirmar tu correo.')).toBeVisible();
  await page.getByLabel('Correo').fill(PERSON.email);
  await page.getByLabel('Contraseña').fill('MiClave2026');
  const request = page.waitForRequest('**/auth/verify-email');
  await page.getByRole('button', { name: 'Entrar' }).click();
  expect((await request).postDataJSON()).toEqual({ token: 'secreto' });
  await expect(title(page, 'Correo confirmado')).toBeVisible();
  await expect(page).toHaveURL('/verify-email');
  await expectSound(page);
  await page.getByRole('link', { name: 'Ir a mi Resumen' }).click();
  await expect(page).toHaveURL('/summary');
});

test('confirmar el correo sin tener espacio invita a crear el primero', async ({ page }) => {
  await signedIn(page, {
    'POST /auth/refresh': ok(NEW_TOKENS),
    'POST /auth/verify-email': ok(),
    'GET /workspaces': ok([]),
  });
  await page.goto('/verify-email#token=secreto');
  await expect(title(page, 'Correo confirmado')).toBeVisible();
  await expect(page).toHaveURL('/verify-email');
  await page.getByRole('link', { name: 'Crear mi primer espacio' }).click();
  await expect(page).toHaveURL('/welcome');
});

test('un enlace de confirmación vencido ofrece otro', async ({ page }) => {
  await signedIn(page, {
    'POST /auth/refresh': ok(NEW_TOKENS),
    'POST /auth/verify-email': problem(404, 'TOKEN_INVALID_OR_EXPIRED', 'No sirve'),
  });
  await page.goto('/verify-email#token=viejo');
  await expect(title(page, 'Este enlace ya no sirve')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reenviar correo' })).toBeVisible();
  await expectSound(page);
});

test('aceptar una invitación', async ({ page }) => {
  await signedIn(page, {
    'POST /invitations/preview': ok(INVITATION),
    'POST /invitations/accept': ok(HOME),
  });
  await page.goto('/invitations#token=abc');
  await expect(title(page, 'Te invitaron')).toBeVisible();
  await expect(page).toHaveURL('/invitations');
  await expect(page.getByText('No podrás gestionar miembros')).toBeVisible();
  await expect(page.getByText('Vence en 3 días')).toBeVisible();
  await expectSound(page);
  const request = page.waitForRequest('**/accept');
  await page.getByRole('button', { name: 'Aceptar invitación' }).click();
  expect((await request).postDataJSON()).toEqual({ token: 'abc' });
  await expect(page).toHaveURL('/summary');
  await expect(page.getByText('Ya formas parte de «Hogar».')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('finanzas.invitation'))).toBeNull();
});

test('el plazo baja solo y, al vencer, ya no deja aceptar', async ({ page }) => {
  let valid = true;
  await page.clock.install();
  const expiresAt = new Date(Date.now() + 10.5 * 60_000).toISOString();
  await signedIn(page, {
    'POST /invitations/preview': (route) =>
      (valid
        ? ok({ ...INVITATION, expiresAt })
        : problem(404, 'TOKEN_INVALID_OR_EXPIRED', 'No sirve'))(route),
  });
  await page.goto('/invitations#token=abc');
  await expect(page.getByText('Vence en 10 minutos')).toBeVisible();
  await page.clock.fastForward('05:00');
  await expect(page.getByText('Vence en 5 minutos')).toBeVisible();
  await page.clock.fastForward('04:50');
  await expect(page.getByText(/Vence en \d+ segundos/)).toBeVisible();
  // El reloj de este equipo va adelantado: el servidor aún la da por buena
  await page.clock.fastForward('00:45');
  await expect(page.getByText(/Vence en|Ya venció/)).toBeHidden();
  await expect(page.getByRole('button', { name: 'Aceptar invitación' })).toBeVisible();
  valid = false;
  await page.clock.fastForward('00:20');
  await expect(title(page, 'Esta invitación ya no sirve')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Aceptar invitación' })).toBeHidden();
});

test('el aviso de «Tus espacios» también cambia al vencer', async ({ page }) => {
  await page.clock.install();
  const expiresAt = new Date(Date.now() + 5.5 * 60_000).toISOString();
  await signedIn(page, {
    ...FULL,
    'GET /me/invitations': ok([{ ...INVITATION, expiresAt }]),
    'GET /workspaces/w-1/invitations': ok([{ ...PENDING, expiresAt }]),
  });
  await page.goto('/settings');
  await expect(page.getByText('Visualizador · Vence en 5 minutos')).toBeVisible();
  await switcher(page).click();
  const dialog = page.getByRole('dialog', { name: 'Tus espacios' });
  await expect(dialog.getByText('Vence en 5 minutos')).toBeVisible();
  await page.clock.fastForward('06:00');
  await expect(dialog.getByText('ya venció. Pídele otra')).toBeVisible();
  await expect(page.getByText('Visualizador · Ya venció')).toBeVisible();
});

test('rechazar una invitación, sin tener sesión', async ({ page }) => {
  await api(page, {
    'POST /invitations/preview': ok(INVITATION),
    'POST /invitations/decline': ok(),
  });
  await page.goto('/invitations#token=abc');
  await page.getByRole('button', { name: 'Rechazar' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Rechazar' }).click();
  await expect(title(page, 'Invitación rechazada')).toBeVisible();
  await expect(page.getByRole('dialog')).toBeHidden();
  await expectSound(page);
});

test('con cuenta pero sin sesión: entra y se une sin volver a pulsar', async ({ page }) => {
  await api(page, {
    'POST /invitations/preview': ok(INVITATION),
    'POST /invitations/accept': ok(HOME),
    'POST /auth/login': ok(TOKENS),
  });
  await page.goto('/invitations#token=abc');
  await page.getByRole('button', { name: 'Entrar y aceptar' }).click();
  await expect(page).toHaveURL('/login?returnUrl=%2Finvitations');
  await page.getByLabel('Correo').fill(PERSON.email);
  await page.getByLabel('Contraseña').fill('MiClave2026');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByText('Ya formas parte de «Hogar».')).toBeVisible();
});

test('sin cuenta: la crea, confirma el correo en otra pestaña y se une', async ({ context }) => {
  const page = await context.newPage();
  let joined = 0;
  const answers = {
    'POST /invitations/preview': ok({ ...INVITATION, hasAccount: false }),
    'GET /workspaces': (route: Route) => ok(joined ? [HOME] : [])(route),
    'POST /auth/register': ok(NEW_TOKENS, 201),
    'POST /auth/refresh': ok(NEW_TOKENS),
    'POST /auth/verify-email': ok(),
    'POST /invitations/accept': (route: Route) => {
      joined++;
      return ok(HOME)(route);
    },
  };
  await api(page, answers);
  await page.goto('/invitations#token=abc');
  await expect(title(page, 'Únete a Hogar')).toBeVisible();
  await expect(page.getByText('La invitación vence en 3 días')).toBeVisible();
  await expect(page.getByLabel('Correo de la invitación')).toHaveValue(PERSON.email);
  await expectSound(page);
  await page.getByLabel('Nombre').fill('Ana');
  await page.getByLabel('Contraseña (mínimo 8)').fill('MiClave2026');
  const request = page.waitForRequest('**/auth/register');
  await page.getByRole('button', { name: 'Crear cuenta y unirme' }).click();
  expect((await request).postDataJSON()).toMatchObject({
    email: PERSON.email,
    name: 'Ana',
    createWorkspace: false,
  });
  await expect(title(page, 'Confirma tu correo para entrar a Hogar')).toBeVisible();
  await expectSound(page);

  const mail = await context.newPage();
  await api(mail, answers);
  await mail.goto('/verify-email#token=correo');
  // Se queda en la confirmación hasta que la persona decide seguir
  await expect(title(mail, 'Correo confirmado')).toBeVisible();
  await expect(mail).toHaveURL('/verify-email');
  expect(joined).toBe(0);
  await expectSound(mail);
  await mail.getByRole('button', { name: 'Entrar al espacio compartido' }).click();
  // Se une la que confirmó, una sola vez; la que esperaba no muestra un error
  await expect(mail.getByText('Ya formas parte de «Hogar».')).toBeVisible();
  await expect(mail).toHaveURL('/summary');
  await expect(page).toHaveURL('/summary');
  expect(joined).toBe(1);
});

test('si lo confirma en otro equipo, se une al volver a esta pestaña', async ({ page }) => {
  await signedIn(page, {
    'POST /auth/refresh': ok(NEW_TOKENS),
    'POST /invitations/preview': ok(INVITATION),
    'POST /invitations/accept': ok(HOME),
    'GET /me': ok(PERSON),
  });
  await page.goto('/invitations#token=abc');
  await page.getByRole('button', { name: 'Aceptar invitación' }).click();
  await expect(title(page, 'Confirma tu correo para entrar a Hogar')).toBeVisible();
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(page.getByText('Ya formas parte de «Hogar».')).toBeVisible();
});

test('una invitación para otra cuenta no se puede aceptar con esta', async ({ page }) => {
  await signedIn(page, {
    'POST /invitations/preview': ok({ ...INVITATION, email: 'eva@correo.com' }),
    'POST /auth/logout': ok(),
  });
  await page.goto('/invitations#token=abc');
  await expect(title(page, 'Esta invitación es para otra cuenta')).toBeVisible();
  await expectSound(page);
  await page.getByRole('button', { name: 'Cerrar sesión y usar esa cuenta' }).click();
  await expect(page.getByRole('button', { name: 'Entrar y aceptar' })).toBeVisible();
});

test('una invitación vencida lo dice, y otro enlace en la misma pestaña funciona', async ({
  page,
}) => {
  await api(page, {
    'POST /invitations/preview': (route) =>
      (route.request().postDataJSON() as { token: string }).token === 'viejo'
        ? problem(404, 'TOKEN_INVALID_OR_EXPIRED', 'No sirve')(route)
        : ok(INVITATION)(route),
  });
  await page.goto('/invitations#token=viejo');
  await expect(title(page, 'Esta invitación ya no sirve')).toBeVisible();
  await expectSound(page);
  await page.evaluate(() => (location.hash = 'token=nuevo'));
  await expect(title(page, 'Te invitaron')).toBeVisible();
  await expect(page).toHaveURL('/invitations');
});

for (const { when, invitation, role, says, toast } of [
  {
    when: 'al aceptar',
    invitation: {},
    role: 'OWNER',
    says: 'Será tuyo al aceptar, y Luis saldrá.',
    toast: '«Hogar» ahora es tuyo.',
  },
  {
    when: 'el día en que se elimina la cuenta de quien invita',
    invitation: { handoverAt: '2027-01-09T17:00:00Z' },
    role: 'EDITOR',
    says: 'Entrarás como editor y será tuyo el 9 ene, cuando se elimine la cuenta de Luis',
    toast: 'Ya formas parte de «Hogar».',
  },
]) {
  test(`invitación a ser dueño, ${when}`, async ({ page }) => {
    await signedIn(page, {
      'POST /invitations/preview': ok({ ...INVITATION, ...invitation, role: 'OWNER' }),
      'POST /invitations/accept': ok({ ...HOME, role }),
    });
    await page.goto('/invitations#token=abc');
    await expect(page.getByText('Luis quiere pasarte un espacio')).toBeVisible();
    await expect(page.getByText(says)).toBeVisible();
    await expectSound(page);
    await page.getByRole('button', { name: 'Aceptar invitación' }).click();
    await expect(page).toHaveURL('/summary');
    await expect(page.getByText(toast)).toBeVisible();
  });
}

test('una sola invitación para quedarse con varios espacios', async ({ page }) => {
  await signedIn(page, {
    'POST /invitations/preview': ok({
      ...INVITATION,
      role: 'OWNER',
      handoverAt: '2027-01-09T17:00:00Z',
      otherWorkspaces: ['Playa', 'Oficina'],
    }),
  });
  await page.goto('/invitations#token=abc');
  await expect(page.getByText('Luis quiere pasarte sus espacios')).toBeVisible();
  await expect(page.getByText('Hogar, Playa y Oficina')).toBeVisible();
  await expect(page.getByText('Entrarás como editor y serán tuyos el 9 ene')).toBeVisible();
  await expectSound(page);
});
