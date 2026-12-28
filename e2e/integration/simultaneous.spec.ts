import { expect, test } from '@playwright/test';
import { register } from './support';

test('dos pestañas editan el mismo movimiento: la segunda no borra lo de la primera', async ({
  page,
  context,
}) => {
  await register(page);
  await page.goto('/accounts');
  await page.getByRole('button', { name: '+ Nueva cuenta' }).click();
  await page.getByLabel('Nombre', { exact: true }).fill('Banco');
  await page.getByLabel('Saldo inicial').fill('5000');
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.goto('/summary');
  await page.getByRole('button', { name: '+ Nuevo movimiento' }).click();
  await page.getByLabel('Monto', { exact: true }).fill('100');
  await page.getByLabel('Categoría', { exact: true }).selectOption('Comida');
  await page.getByLabel('Nota (opcional)').fill('Mercado');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  const other = await context.newPage();
  await other.goto('/summary');
  for (const tab of [page, other]) {
    await tab.getByRole('button', { name: /^Editar Mercado/ }).click();
    await expect(tab.getByLabel('Monto', { exact: true })).toHaveValue('100.00');
  }
  const save = { name: 'Guardar cambios' };
  await other.getByLabel('Monto', { exact: true }).fill('1000');
  await other.getByRole('button', save).click();
  await expect(other.getByText('Cambios guardados.')).toBeVisible();

  await page.getByLabel('Nota (opcional)').fill('Mercado del sábado');
  await page.getByRole('button', save).click();
  await expect(page.getByRole('dialog').getByRole('alert').last()).toContainText('cambió');
  await page.getByRole('button', { name: 'Ver cómo quedó' }).click();
  await expect(page.getByLabel('Monto', { exact: true })).toHaveValue('1,000.00');
  await page.getByLabel('Nota (opcional)').fill('Mercado del sábado');
  await page.getByRole('button', save).click();
  await expect(page.getByText('Cambios guardados.')).toBeVisible();
  const row = page.getByRole('button', { name: /^Editar Mercado del sábado/ });
  await expect(row).toBeVisible();
  await expect(page.getByRole('region', { name: 'Últimos movimientos' })).toContainText('1,000.00');
});
