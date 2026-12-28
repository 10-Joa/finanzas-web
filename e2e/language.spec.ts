import { expect, test } from '@playwright/test';
import { expectEnglish, inEnglish } from './english';
import { PERSON, SESSION, TOKENS, WORKSPACE, api, ok, signedIn } from './support';

// Los nombres de prueba van sin palabras en español: así, lo que aparezca es un texto sin traducir
const HOME = { ...WORKSPACE, id: 'w-2', name: 'Beta' };
const WORK = { ...WORKSPACE, id: 'w-3', name: 'Gamma', role: 'EDITOR' };
const SPACE = { ...WORKSPACE, name: 'Alfa' };
const GOING = { deletionAt: '2027-01-09T17:00:00Z' };
const LATER = new Date(Date.now() + 3.5 * 86_400_000).toISOString();
const ANA = { ...PERSON, email: 'ana@mail.com' };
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

test('sin elegir idioma la app sigue en español, aunque el navegador esté en inglés', async ({
  browser,
}) => {
  const context = await browser.newContext({ locale: 'en-US' });
  const page = await context.newPage();
  await api(page);
  await page.goto('/login');
  await expect(page.getByText('Entra a tu espacio')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await context.close();
});
