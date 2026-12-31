import { Page, expect, test } from '@playwright/test';
import { register } from './support';

const save = async (page: Page, name = 'Guardar') => {
  await page.getByRole('dialog').getByRole('button', { name, exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
};

test('una tarjeta en soles y dólares, y un fijo semanal, contra el servidor real', async ({
  page,
}) => {
  await register(page);
  await page.goto('/accounts');
  await page.getByRole('button', { name: '+ Nueva cuenta' }).click();
  await page.getByLabel('Nombre', { exact: true }).fill('Banco');
  await page.getByLabel('Tipo', { exact: true }).selectOption('SAVINGS');
  await page.getByLabel('Saldo inicial').fill('5000');
  await save(page, 'Crear cuenta');

  // Las tres cifras salen siempre
  await page.getByRole('button', { name: '+ Nueva cuenta' }).click();
  await page.getByLabel('Nombre', { exact: true }).fill('Visa');
  await page.getByLabel('Tipo', { exact: true }).selectOption('CREDIT_CARD');
  await page.getByLabel('Deuda actual', { exact: true }).fill('850');
  await save(page, 'Crear cuenta');
  const card = page.getByRole('region', { name: 'Tarjetas de crédito' });
  await expect(card).toContainText(/Deuda en soles\s*S\/\s850.00/);
  await expect(card).toContainText(/Deuda en dólares\s*\$\s0.00/);
  await expect(card).toContainText(/Deuda total\s*S\/\s850.00/);

  // La primera compra en dólares activa la moneda y guarda el tipo de cambio
  await page.getByRole('button', { name: 'Compra con Visa' }).click();
  await page.getByRole('radio', { name: 'Dólares (USD)' }).check();
  await page.getByLabel(/^Monto/).fill('40');
  await page.getByLabel(/^Tipo de cambio/).fill('3.75');
  await page
    .getByRole('dialog')
    .getByLabel('Categoría', { exact: true })
    .selectOption({ index: 1 });
  await save(page);
  await expect(card).toContainText(/Deuda en dólares\s*\$\s40.00/);
  await expect(card).toContainText(/Deuda total aproximada\s*S\/\s1,000.00/);

  // Una compra anotada en soles por error se pasa a dólares, y de vuelta
  await page.getByRole('link', { name: 'Movimientos de Visa' }).click();
  await expect(page.getByRole('heading', { name: 'Visa', exact: true })).toBeVisible();
  for (const [coin, soles, dollars] of [
    ['Soles (PEN)', '890.00', '0.00'],
    ['Dólares (USD)', '850.00', '40.00'],
  ]) {
    await page
      .getByRole('button', { name: /^Editar / })
      .first()
      .click();
    await page.getByRole('radio', { name: coin }).check();
    await save(page, 'Guardar cambios');
    await expect(page.getByText('Deuda en soles').locator('..')).toContainText(soles);
    await expect(page.getByText('Deuda en dólares').locator('..')).toContainText(dollars);
  }
  await page.goto('/accounts');

  // Corregir solo la deuda en dólares
  await page.getByRole('button', { name: 'Editar Visa' }).click();
  await page.getByLabel(/^Deuda actual en dólares/).fill('20');
  await save(page);
  await expect(card).toContainText(/Deuda en dólares\s*\$\s20.00/);

  // Pagar las dos, con 15 de intereses
  await page.getByRole('button', { name: 'Pagar Visa' }).click();
  await expect(page.getByLabel('Lo que te cuesta, en soles')).toHaveValue('75.00');
  await page.getByLabel('Pagas de la deuda en soles').fill('865');
  await expect(page.getByRole('checkbox', { name: /15.00 de más/ })).toBeChecked();
  await save(page, 'Pagar');
  await expect(card).toContainText(/Deuda en soles\s*S\/\s0.00/);
  await expect(card).toContainText(/Deuda en dólares\s*\$\s0.00/);
  await expect(page.getByRole('region', { name: 'Efectivo, bancos y ahorro' })).toContainText(
    '4,060.00',
  );
  await page.getByRole('link', { name: 'Movimientos de Visa' }).click();
  await expect(page.getByRole('region', { name: 'Mes a mes' })).toContainText('S/ 940.00');
  const movements = page.getByRole('region', { name: 'Movimientos' }).getByRole('listitem');
  await expect(movements).toHaveCount(4);
  await expect(movements.filter({ hasText: 'Intereses y comisiones' })).toHaveCount(1);

  // Un fijo semanal
  await page.goto('/recurring');
  await page.getByRole('button', { name: '+ Nuevo fijo' }).click();
  await page.getByRole('radio', { name: 'Cada semana' }).check();
  await page.getByLabel('Nombre', { exact: true }).fill('Mercado');
  await page.getByLabel(/^Monto/).fill('400');
  await page.getByLabel('Día de la semana').selectOption('Lunes');
  await page.getByLabel('Empieza').fill('2030-01-01');
  await page
    .getByRole('dialog')
    .getByLabel('Categoría', { exact: true })
    .selectOption({ index: 1 });
  await save(page);
  await expect(page.getByRole('listitem').filter({ hasText: 'Mercado' })).toContainText(
    'Próximo: 7 ene 2030',
  );
  await expect(page.getByText('Gastos fijos del mes').locator('..')).toContainText(
    /1,600.00|2,000.00/,
  );
});
