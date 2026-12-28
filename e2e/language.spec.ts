import { Page, expect, test } from '@playwright/test';
import { expectEnglish, inEnglish } from './english';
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

// Los nombres de prueba van sin palabras en español: así, lo que aparezca es un texto sin traducir
const HOME = { ...WORKSPACE, id: 'w-2', name: 'Beta' };
const WORK = { ...WORKSPACE, id: 'w-3', name: 'Gamma', role: 'EDITOR' };
const SPACE = { ...WORKSPACE, name: 'Alfa' };
const GOING = { deletionAt: '2027-01-09T17:00:00Z' };
const LATER = new Date(Date.now() + 3.5 * 86_400_000).toISOString();
const ANA = { ...PERSON, email: 'ana@mail.com', locale: 'en-US' };
const ME = { userId: PERSON.id, name: 'Ana', email: ANA.email, role: 'OWNER' };
const LUIS = { userId: 'p-2', name: 'Luis', email: 'luis@mail.com', role: 'EDITOR' };
const INVITATION = {
  workspaceName: 'Delta',
  invitedBy: 'Luis',
  role: 'EDITOR',
  email: ANA.email,
  hasAccount: true,
  expiresAt: LATER,
};
const DATA = {
  'POST /auth/refresh': ok({ ...TOKENS, user: ANA }),
  'GET /workspaces': ok([SPACE, HOME, WORK]),
  'GET /workspaces/w-1/members': ok([ME, LUIS]),
  'GET /workspaces/w-2/members': ok([ME, LUIS]),
  'GET /workspaces/w-3/members': ok([ME, LUIS]),
  'GET /workspaces/w-1/invitations': ok([
    { id: 'i-1', email: 'eva@mail.com', role: 'VIEWER', expiresAt: LATER },
  ]),
  'GET /me/invitations': ok([INVITATION]),
  'GET /me/sessions': ok([SESSION, { ...SESSION, id: 's-2', current: false, device: undefined }]),
  'POST /invitations/preview': ok(INVITATION),
};

for (const [path, heading] of [
  ['/login', 'Finanzas'],
  ['/register', 'Create account'],
  ['/forgot-password', 'Reset password'],
  ['/reset-password#token=abc', 'New password'],
  ['/reset-password', 'This link no longer works'],
  ['/invitations#token=abc', 'You’ve been invited'],
  ['/unavailable', 'We couldn’t connect'],
] as const) {
  test(`en inglés, sin sesión: ${path}`, async ({ page }) => {
    await inEnglish(page);
    await api(page, DATA);
    await page.goto(path);
    await expect(page.getByRole('heading', { name: heading, level: 1 })).toBeVisible();
    await expectEnglish(page);
  });
}

for (const [path, heading] of [
  ['/settings', 'Settings'],
  ['/settings/backup', 'Backup'],
  ['/settings/delete-account', 'Delete my account'],
  ['/settings/delete-space/w-2', 'Delete “Beta”'],
  ['/more', 'More'],
  ['/nowhere', 'Page not found'],
  ['/welcome', 'Create your first space'],
  ['/welcome/backup', 'Get back to your space'],
  ['/welcome/categories', 'Choose your categories'],
  ['/verify-email', 'Email confirmed'],
] as const) {
  test(`en inglés, con sesión: ${path}`, async ({ page }) => {
    await inEnglish(page);
    const first = path === '/welcome' || path === '/welcome/backup';
    await signedIn(page, first ? { ...DATA, 'GET /workspaces': ok([]) } : DATA);
    await page.goto(path);
    await expect(page.getByRole('heading', { name: heading, level: 1 })).toBeVisible();
    await expectEnglish(page);
  });
}

test('en inglés, los avisos y las ventanas de Ajustes', async ({ page }) => {
  await inEnglish(page);
  const person = { ...ANA, emailVerified: false };
  await signedIn(page, {
    ...DATA,
    'POST /auth/refresh': ok({ ...TOKENS, user: person }),
    'GET /workspaces': ok([{ ...SPACE, ...GOING, deletionReason: 'SPACE' }, HOME, WORK]),
  });
  await page.goto('/settings');
  await expect(
    page.getByRole('complementary', { name: 'This space will be deleted' }),
  ).toBeVisible();
  await expect(page.getByText('“Alfa” will be deleted for everyone on Jan 9')).toBeVisible();
  await expect(page.getByText('Confirm your email to send')).toBeVisible();
  await expectEnglish(page);

  for (const name of ['Change name', 'Change password', /^Space: Alfa/]) {
    await page.getByRole('button', { name }).first().click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expectEnglish(page);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();
  }
});

test('en inglés, el enlace del correo que ya no sirve', async ({ page }) => {
  await inEnglish(page);
  await signedIn(page, {
    ...DATA,
    'POST /auth/refresh': ok({ ...TOKENS, user: { ...ANA, emailVerified: false } }),
  });
  await page.goto('/verify-email');
  await expect(page.getByRole('heading', { name: 'This link no longer works' })).toBeVisible();
  await expect(page.getByText('You’re signed in as ana@mail.com.')).toBeVisible();
  await expectEnglish(page);
});

test('en inglés, invitar y quitar a alguien', async ({ page }) => {
  await inEnglish(page);
  await signedIn(page, DATA);
  await page.goto('/settings');
  await expect(page.getByText(/Viewer · Expires in 3 days, on [A-Z][a-z]{2} \d+/)).toBeVisible();
  await page.getByRole('button', { name: '+ Invite' }).click();
  await expect(page.getByRole('dialog', { name: 'Invite to Alfa' })).toBeVisible();
  await page.getByRole('button', { name: 'Send by email' }).click();
  await expect(page.getByText('Enter their email.')).toBeVisible();
  await expectEnglish(page);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Remove Luis' }).click();
  await expect(page.getByRole('dialog', { name: 'Remove Luis' })).toBeVisible();
  await expectEnglish(page);
});

const card = (page: Page, name: string) => page.getByRole('region', { name });
const language = (page: Page) => page.locator('html').getAttribute('lang');

test('la primera vez se abre en el idioma del navegador; si no es ninguno de los dos, en español', async ({
  browser,
}) => {
  for (const [locale, says] of [
    ['en-GB', 'Sign in to your space'],
    ['es-MX', 'Entra a tu espacio'],
    ['pt-BR', 'Entra a tu espacio'],
  ]) {
    const context = await browser.newContext({ locale });
    const page = await context.newPage();
    await api(page);
    await page.goto('/login');
    await expect(page.getByText(says)).toBeVisible();
    await context.close();
  }
});

test('al entrar manda el idioma de la cuenta, y se queda al salir', async ({ browser }) => {
  const context = await browser.newContext({ locale: 'en-US' });
  const page = await context.newPage();
  await api(page, {
    'POST /auth/login': ok(TOKENS),
    'POST /auth/logout': ok({}),
  });
  await page.goto('/login?returnUrl=%2Fweek');
  await page.getByLabel('Email').fill(PERSON.email);
  await page.getByLabel('Password').fill('MiClave2026');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL('/week');
  await expect(page.getByRole('heading', { name: /^Semana/ })).toBeVisible();
  // En el celular está en «Más»
  if ((page.viewportSize()?.width ?? 0) < 768) await page.goto('/more');
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(page.getByText('Entra a tu espacio')).toBeVisible();
  await context.close();
});

test('se cambia en Ajustes, se guarda en la cuenta y vuelve a la misma página', async ({
  page,
}) => {
  let locale = 'es-PE';
  const asked: string[] = [];
  await signedIn(page, {
    ...DATA,
    'POST /auth/refresh': (route) => ok({ ...TOKENS, user: { ...ANA, locale } })(route),
    'PUT /me/language': (route) => {
      const body = route.request().postDataJSON() as { language: string };
      asked.push(`${route.request().headers()['accept-language']} ${body.language}`);
      locale = body.language === 'en' ? 'en-US' : 'es-PE';
      return ok({ ...ANA, locale })(route);
    },
  });
  await page.goto('/settings');
  await expect(card(page, 'Apariencia').getByRole('radio', { name: 'Español' })).toBeChecked();
  await expectSound(page);
  await card(page, 'Apariencia').getByRole('radio', { name: 'English' }).click();
  await expect(card(page, 'Appearance').getByRole('radio', { name: 'English' })).toBeChecked();
  await expect(page).toHaveURL('/settings');
  await expectEnglish(page);

  await card(page, 'Appearance').getByRole('radio', { name: 'Español' }).click();
  await expect(card(page, 'Apariencia').getByRole('radio', { name: 'Español' })).toBeChecked();
  expect(asked).toEqual(['es en', 'en es']);
});

test('una cuenta en inglés no recarga sin fin aunque falte el archivo que pone el idioma', async ({
  page,
}) => {
  let opened = 0;
  await signedIn(page, {
    'POST /auth/refresh': (route) => {
      opened++;
      return ok({ ...TOKENS, user: { ...PERSON, locale: 'en-US' } })(route);
    },
  });
  await page.route('**/theme.js', (route) => route.abort());
  await page.goto('/summary');
  await expect(page.getByRole('link', { name: 'Week' }).first()).toBeVisible();
  expect(opened).toBe(2);
});

test('si no se pudo guardar, lo dice y sigue en el que estaba', async ({ page }) => {
  await signedIn(page, {
    ...DATA,
    'POST /auth/refresh': ok(TOKENS),
    'PUT /me/language': problem(500, 'X'),
  });
  await page.goto('/settings');
  await card(page, 'Apariencia').getByRole('radio', { name: 'English' }).click();
  await expect(card(page, 'Apariencia').getByRole('alert')).toContainText('Algo falló');
  await expect(card(page, 'Apariencia').getByRole('radio', { name: 'Español' })).toBeChecked();
  expect(await language(page)).toBe('es');
});

test('el enlace del correo sirve aunque la app tenga que cambiar de idioma al abrirse', async ({
  page,
}) => {
  const sent: unknown[] = [];
  await signedIn(page, {
    ...DATA,
    'POST /auth/refresh': ok({ ...TOKENS, user: { ...ANA, emailVerified: false } }),
    'POST /auth/verify-email': (route) => {
      sent.push(route.request().postDataJSON());
      return ok()(route);
    },
  });
  await page.goto('/verify-email#token=secreto');
  await expect(page.getByRole('heading', { name: /confirmed/i })).toBeVisible();
  expect(await language(page)).toBe('en');
  expect(sent).toEqual([{ token: 'secreto' }]);
});
