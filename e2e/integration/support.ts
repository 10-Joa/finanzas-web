import { readFileSync } from 'node:fs';
import { Page, expect } from '@playwright/test';

export const PASSWORD = 'MiClave2026';
export const newEmail = () => `web-${crypto.randomUUID()}@example.com`;

/** Crea la cuenta, no cambia los datos del espacio y elige dos categorías de ejemplo. */
export async function register(page: Page, email = newEmail(), name = 'Ana'): Promise<string> {
  await page.goto('/register');
  await page.getByLabel('Nombre').fill(name);
  await page.getByLabel('Correo').fill(email);
  await page.getByLabel('Contraseña (mínimo 8 caracteres)').fill(PASSWORD);
  await page.getByLabel('Repetir contraseña').fill(PASSWORD);
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await expect(page).toHaveURL('/welcome');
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

/** Sin servidor de correo, el backend de pruebas escribe el mensaje en su log: de ahí sale el último enlace. */
export async function linkFor(email: string, page: string): Promise<string> {
  const find = () => {
    const mails = readFileSync(process.env['API_LOG'] ?? '', 'utf8')
      .split('para=')
      .slice(1);
    const links = mails
      .filter((mail) => mail.startsWith(email))
      .flatMap((mail) => new RegExp(`/${page}#token=[\\w-]+`).exec(mail)?.[0] ?? []);
    return links.at(-1) ?? '';
  };
  await expect.poll(find).toContain('token=');
  return find();
}
