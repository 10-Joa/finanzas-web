import { Page, expect, test } from '@playwright/test';
import { Answer, PERSON, TOKENS, expectSound, ok, signedIn } from './support';

/** Con el correo sin confirmar no se suben ni descargan archivos. Lo demás se usa igual. */
const GOAL = { id: 'trip', name: 'Cusco', status: 'SAVING', currency: 'PEN', saved: 0 };
const PENDING = { ...PERSON, emailVerified: false };
const DATA: Record<string, Answer> = {
  'POST /auth/refresh': ok({ ...TOKENS, user: PENDING }),
  'GET /me': ok(PENDING),
  'GET /savings/goals': ok([GOAL]),
  'GET /savings/summary': ok({ totalSaved: 0, activeGoals: 1, goals: [GOAL] }),
  'GET /savings/goals/trip/progress': ok({ averageMonthly: 0, saved: 0 }),
  'GET /savings/goals/trip/contributions': ok([]),
  'GET /savings/goals/trip/items': ok([]),
  'GET /savings/goals/trip/places': ok([]),
  'POST /auth/resend-verification': ok({ emailSent: true }),
};
const refused = (page: Page) =>
  page.getByText('Confirma tu correo para subir o descargar archivos.', { exact: true });

for (const [name, path, button] of [
  ['importar', '/settings/import', 'Elegir archivo'],
  ['cargar una copia', '/settings/backup', 'Elegir archivo'],
  ['descargar una copia', '/settings/backup', /^Descargar/],
  ['exportar', '/reports', 'Exportar CSV'],
] as const) {
  test(`sin confirmar el correo no deja ${name}, y ofrece otro`, async ({ page }) => {
    await signedIn(page, DATA);
    let chooser = false;
    page.on('filechooser', () => (chooser = true));
    await page.goto(path);
    await page.getByRole('main').getByRole('button', { name: button }).first().click();
    await expect(refused(page)).toBeVisible();
    expect(chooser).toBe(false);
    await expectSound(page);
    await page.locator('app-toast').getByRole('button', { name: 'Reenviar correo' }).click();
    await expect(page.locator('app-toast')).toContainText('Te enviamos otro enlace');
  });
}

test('sin confirmar el correo la meta se usa, pero sin foto', async ({ page }) => {
  await signedIn(page, DATA);
  await page.goto('/goals?goal=trip');
  await page.getByRole('radio', { name: 'Ficha y gastos' }).click();
  await page.getByRole('button', { name: 'Agregar foto' }).click();
  await expect(refused(page)).toBeVisible();
});
