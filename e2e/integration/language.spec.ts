import { expect, test } from '@playwright/test';
import { PASSWORD, login, mailsFor, newEmail, register } from './support';

test('el idioma elegido llega a los demás equipos, a los errores y a los correos', async ({
  browser,
  page,
}) => {
  const email = await register(page);
  expect(mailsFor(email).join()).toContain('Confirma tu correo');
  await page.goto('/settings');
  const saved = page.waitForResponse('**/me/language');
  await page.getByRole('radio', { name: 'English' }).click();
  expect((await saved).status()).toBe(200);
  await expect(page.getByRole('heading', { name: 'Appearance' })).toBeVisible();

  const other = await (await browser.newContext()).newPage();
  await other.goto('/login');
  await login(other, email, 'NoEsEsta2026');
  await expect(other.getByRole('alert')).toContainText('Correo o contraseña incorrectos');
  await login(other, email, PASSWORD);
  await expect(other).toHaveURL('/summary');
  await expect(other.locator('html')).toHaveAttribute('lang', 'en');

  await other.goto('/settings');
  await other
    .getByRole('button', { name: 'Sign out', exact: true })
    .filter({ visible: true })
    .first()
    .click();
  await other.getByRole('textbox', { name: 'Email' }).fill(email);
  await other.getByLabel('Password').fill('NoEsEsta2026');
  await other.getByRole('button', { name: 'Sign in' }).click();
  await expect(other.getByRole('alert')).toContainText('Incorrect email or password');

  await other.goto('/forgot-password');
  await other.getByRole('textbox', { name: 'Email' }).fill(email);
  await other.getByRole('button', { name: /link/i }).click();
  await expect.poll(() => mailsFor(email).at(-1)).toContain('Hi,');
});

test('quien llega con el navegador en inglés crea así su cuenta', async ({ browser }) => {
  const context = await browser.newContext({ locale: 'en-US' });
  const page = await context.newPage();
  const email = newEmail();
  await page.goto('/register');
  await page.getByLabel('Name').fill('Ana');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel(/^Password/).fill(PASSWORD);
  await page.getByLabel('Confirm password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL('/welcome');
  await expect.poll(() => mailsFor(email).join()).toContain('Confirm your email');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});
