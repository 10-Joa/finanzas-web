import { expect, test } from '@playwright/test';
import { register } from './support';

test('al corregir un fijo cambia también lo que está por confirmar', async ({ page }) => {
  await register(page);
  await page.goto('/accounts');
  await page.getByRole('button', { name: '+ Nueva cuenta' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Nombre', { exact: true }).fill('Banco');
  await dialog.getByLabel('Tipo', { exact: true }).selectOption('SAVINGS');
  await dialog.getByLabel('Saldo inicial').fill('1000');
  await dialog.getByRole('button', { name: 'Crear cuenta' }).click();
  await expect(dialog).toHaveCount(0);

  // Toca hoy: el servidor lo deja por confirmar enseguida
  await page.goto('/recurring');
  await page.getByRole('button', { name: '+ Nuevo fijo' }).click();
  const today = await dialog.getByLabel('Empieza').inputValue();
  await dialog.getByLabel('Nombre', { exact: true }).fill('Bono');
  await dialog.getByLabel(/^Monto/).fill('300');
  await dialog.getByLabel('Día del mes').fill(`${Number(today.slice(8))}`);
  await dialog.getByLabel('Categoría', { exact: true }).selectOption({ index: 1 });
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog).toHaveCount(0);
  const pending = page
    .getByRole('region', { name: 'Pendientes' })
    .getByRole('listitem')
    .filter({ hasText: 'Bono' });
  await expect(async () => {
    await page.goto('/summary');
    await expect(pending.locator('strong')).toHaveText('−300.00', { timeout: 2000 });
  }).toPass({ timeout: 30_000 });

  await page.goto('/recurring');
  await page.getByRole('button', { name: 'Editar Bono' }).click();
  await dialog.getByRole('radio', { name: 'Ingreso' }).check();
  await dialog.getByLabel(/^Monto/).fill('350');
  await dialog.getByLabel('Categoría', { exact: true }).selectOption('Sueldo');
  await dialog.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(dialog).toHaveCount(0);
  await page.goto('/summary');
  await expect(pending).toHaveCount(1);
  await expect(pending.locator('strong')).toHaveText(/^\+?350\.00$/);
});
