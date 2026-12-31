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

test('al cambiar la cuenta de un fijo ya confirmado, lo dice y deja corregir los saldos', async ({
  page,
}) => {
  await register(page);
  await page.goto('/accounts');
  const dialog = page.getByRole('dialog');
  for (const name of ['Banco', 'Otro']) {
    await page.getByRole('button', { name: '+ Nueva cuenta' }).click();
    await dialog.getByLabel('Nombre', { exact: true }).fill(name);
    await dialog.getByLabel('Tipo', { exact: true }).selectOption('SAVINGS');
    await dialog.getByLabel('Saldo inicial').fill('1000');
    await dialog.getByRole('button', { name: 'Crear cuenta' }).click();
    await expect(dialog).toHaveCount(0);
  }

  // «Anotarlo solo» y toca hoy: el servidor lo confirma enseguida
  await page.goto('/recurring');
  await page.getByRole('button', { name: '+ Nuevo fijo' }).click();
  const today = await dialog.getByLabel('Empieza').inputValue();
  await dialog.getByRole('radio', { name: 'Ingreso' }).check();
  await dialog.getByLabel('Nombre', { exact: true }).fill('Bono');
  await dialog.getByLabel(/^Monto/).fill('300');
  await dialog.getByLabel('Cuenta', { exact: true }).selectOption({ label: 'Banco' });
  await dialog.getByLabel('Día del mes').fill(`${Number(today.slice(8))}`);
  await dialog.getByLabel('Categoría', { exact: true }).selectOption('Sueldo');
  await dialog.getByRole('radio', { name: 'Anotarlo solo' }).check();
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog).toHaveCount(0);
  const balances = page.getByRole('region', { name: 'Saldo por cuenta' });
  await expect(async () => {
    await page.goto('/summary');
    await expect(balances).toContainText('1,300.00', { timeout: 2000 });
  }).toPass({ timeout: 30_000 });

  await page.goto('/recurring');
  await page.getByRole('button', { name: 'Editar Bono' }).click();
  await dialog.getByLabel('Cuenta', { exact: true }).selectOption({ label: 'Otro' });
  await dialog.getByRole('button', { name: 'Guardar cambios' }).click();
  const notice = page.getByRole('dialog', { name: 'Fijo guardado' });
  await expect(notice).toContainText('300.00 en Banco');
  await notice.getByRole('button', { name: 'Editar ese movimiento' }).click();
  const form = page.getByRole('dialog', { name: 'Editar movimiento' });
  await form.getByLabel('Cuenta', { exact: true }).selectOption({ label: 'Otro' });
  await form.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.goto('/summary');
  const line = (name: string) => balances.getByRole('listitem').filter({ hasText: name });
  await expect(line('Banco')).toContainText('1,000.00');
  await expect(line('Otro')).toContainText('1,300.00');
});
