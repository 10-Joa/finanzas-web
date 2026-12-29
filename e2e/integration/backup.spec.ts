import { Page, expect, test } from '@playwright/test';
import { PASSWORD, registerVerified } from './support';

const pick = (page: Page, path: string) =>
  page.getByLabel('Archivo de la copia').setInputFiles(path);

test('descargar un espacio, reemplazarlo con su copia y cargarlo como otro', async ({ page }) => {
  await registerVerified(page);
  const addAccount = async (name: string, amount: string) => {
    await page.goto('/accounts');
    await page.getByRole('button', { name: '+ Nueva cuenta' }).click();
    await page.getByLabel('Nombre', { exact: true }).fill(name);
    await page.getByLabel('Saldo inicial').fill(amount);
    await page.getByRole('button', { name: 'Crear cuenta' }).click();
    await expect(page.getByRole('main').getByText(name).first()).toBeVisible();
  };
  await addAccount('Billetera', '321.50');

  await page.goto('/settings/backup');
  const file = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Descargar «Mis finanzas»' }).click();
  const copy = await (await file).path();
  // Lo de después de la copia no debe estar al volver
  await addAccount('Posterior', '9');

  // Reemplazar: una contraseña mala no cambia nada
  await page.goto('/settings/backup');
  await pick(page, copy);
  await expect(page.getByText(/Trae 1 cuenta\./)).toBeVisible();
  await page.getByRole('radio', { name: /Reemplazar el que tengo/ }).check();
  await page.getByLabel('Tu contraseña').fill('NoEsEsta1');
  await page.getByRole('button', { name: 'Reemplazar «Mis finanzas»' }).click();
  await expect(page.getByLabel('Tu contraseña')).toHaveAttribute('aria-invalid', 'true');
  await page.getByLabel('Tu contraseña').fill(PASSWORD);
  await page.getByRole('button', { name: 'Reemplazar «Mis finanzas»' }).click();
  await expect(page).toHaveURL('/summary');
  await page.goto('/accounts');
  await expect(page.getByRole('main').getByText('Billetera').first()).toBeVisible();
  await expect(
    page
      .getByRole('main')
      .getByText(/321\.50/)
      .first(),
  ).toBeVisible();
  await expect(page.getByText('Posterior')).toHaveCount(0);
  await page.goto('/settings/history');
  await expect(
    page.getByText('creó este espacio desde una copia de seguridad').first(),
  ).toBeVisible();

  // Como uno nuevo, al lado del que ya está
  await page.goto('/settings/backup');
  await pick(page, copy);
  await page.getByRole('radio', { name: /Crear uno nuevo/ }).check();
  await page.getByRole('button', { name: 'Cargar la copia' }).click();
  await expect(page.getByText('«Mis finanzas (copia)» está cargado.')).toBeVisible();

  // El anterior sigue ahí 14 días, y se puede conservar
  await page
    .getByRole('button', { name: /Espacio/ })
    .filter({ visible: true })
    .click();
  await page
    .getByRole('dialog')
    .getByRole('listitem')
    .filter({ hasText: 'Se borrará' })
    .getByRole('button', { name: 'Cambiar a Mis finanzas' })
    .click();
  await expect(page.getByRole('button', { name: 'Conservar el espacio' })).toBeVisible();
  await page.goto('/accounts');
  await expect(page.getByRole('main').getByText('Posterior').first()).toBeVisible();
  await page.getByRole('button', { name: 'Conservar el espacio' }).click();
  await expect(page.getByText('«Mis finanzas» se queda. No se borró nada.')).toBeVisible();
});
