import { readFileSync } from 'node:fs';
import { Page, expect } from '@playwright/test';

export const PASSWORD = 'MiClave2026';
export const newEmail = () => `web-${crypto.randomUUID()}@example.com`;

/** Crea la cuenta, su primer espacio con los valores propuestos y dos categorías de ejemplo. */
export async function register(page: Page, email = newEmail(), name = 'Ana'): Promise<string> {
  await page.goto('/register');
  await page.getByLabel('Nombre').fill(name);
  await page.getByLabel('Correo').fill(email);
  await page.getByLabel('Contraseña (mínimo 8 caracteres)').fill(PASSWORD);
  await page.getByLabel('Repetir contraseña').fill(PASSWORD);
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await expect(page).toHaveURL('/welcome');
  await page.getByLabel('Nombre del espacio').fill('Mis finanzas');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByLabel('Comida').check();
  await page.getByLabel('Sueldo').check();
  await page.getByRole('button', { name: 'Empezar' }).click();
  await expect(page).toHaveURL('/summary');
  return email;
}

export async function login(page: Page, email: string, password: string): Promise<void> {
  await page.getByLabel('Correo').fill(email);
  await page.getByLabel('Contraseña').fill(password);
  await page.getByRole('button', { name: 'Entrar' }).click();
}

/** Sin servidor de correo, el backend de pruebas escribe cada mensaje en su log. */
export function mailsFor(email: string): string[] {
  return readFileSync(process.env['API_LOG'] ?? '', 'utf8')
    .split('para=')
    .slice(1)
    .filter((mail) => mail.startsWith(email));
}

/** El último enlace que le llegó a esa página. */
export async function linkFor(email: string, page: string): Promise<string> {
  const find = () => {
    const links = mailsFor(email).flatMap(
      (mail) => new RegExp(`/${page}#token=[\\w-]+`).exec(mail)?.[0] ?? [],
    );
    return links.at(-1) ?? '';
  };
  await expect.poll(find).toContain('token=');
  return find();
}

/** Como `register`, y confirma el correo con el enlace que le llega: hace falta para subir o descargar archivos. */
export async function registerVerified(page: Page, name = 'Ana'): Promise<string> {
  const email = await register(page, newEmail(), name);
  await page.goto(await linkFor(email, 'verify-email'));
  await expect(page.getByRole('heading', { name: 'Correo confirmado' })).toBeVisible();
  await page.goto('/summary');
  return email;
}
