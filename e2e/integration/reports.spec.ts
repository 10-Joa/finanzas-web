import { readFileSync } from 'node:fs';
import { Page, expect, test } from '@playwright/test';
import { registerVerified } from './support';

const closed = (page: Page) => expect(page.getByRole('dialog')).toHaveCount(0);
const day = (offset: number) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(
    Date.now() + offset * 86_400_000,
  );
const figure = (page: Page, label: RegExp) =>
  page.getByRole('term').filter({ hasText: label }).locator('..');

async function account(page: Page, name: string, type: string, currency = 'PEN') {
  await page.getByRole('button', { name: '+ Nueva cuenta' }).click();
  await page.getByLabel('Nombre', { exact: true }).fill(name);
  await page.getByLabel('Tipo', { exact: true }).selectOption(type);
  await page.getByLabel('Moneda').selectOption(currency);
  await page.getByLabel(/^(Saldo inicial|Deuda actual)$/).fill('1000');
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await closed(page);
}

async function move(page: Page, type: string, amount: string, from: string, category: string) {
  await page.getByRole('button', { name: '+ Nuevo movimiento' }).click();
  await page.getByRole('radio', { name: type }).check();
  await page.getByLabel(/^Monto/).fill(amount);
  await page.getByLabel('Cuenta', { exact: true }).selectOption(from);
  await page.getByLabel('Categoría', { exact: true }).selectOption(category);
  await page.getByLabel(/^Nota/).fill('Año nuevo');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await closed(page);
}

test('reportes: cifras, una cuenta, tarjetas, lo que viene en dólares y el CSV', async ({
  page,
}) => {
  await registerVerified(page);
  await page.goto('/accounts');
  await account(page, 'Banco', 'SAVINGS');
  await account(page, 'Dólares', 'SAVINGS', 'USD');
  await account(page, 'Visa', 'CREDIT_CARD');
  await page.getByRole('button', { name: 'Pagar Visa' }).click();
  await page.getByLabel('Desde').selectOption('Banco');
  await page.getByLabel(/^Monto( que sale)?$/).fill('100');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await closed(page);
  await page.goto('/summary');
  await move(page, 'Ingreso', '2000', 'Banco', 'Sueldo');
  await move(page, 'Egreso', '300', 'Banco', 'Comida');
  await move(page, 'Egreso', '70', 'Visa', 'Comida');

  // La compra con tarjeta no suma; su pago, sí
  await page.goto('/reports');
  await expect(figure(page, /^Ingresos \(/)).toContainText('S/ 2,000.00');
  await expect(figure(page, /^Egresos \(/)).toContainText('S/ 400.00');
  await expect(figure(page, /^Tasa de ahorro/)).toContainText('80.0 %');
  await page.getByRole('button', { name: /Pago de tarjetas/ }).click();
  await expect(page.getByRole('list', { name: 'Compras con tarjeta' })).toContainText(
    /Comida\s*70\.00/,
  );
  await page.getByRole('combobox', { name: 'Cuenta' }).selectOption('Visa');
  await expect(figure(page, /^Egresos \(/)).toContainText('S/ 100.00');
  await page.getByRole('combobox', { name: 'Cuenta' }).selectOption('Todas las cuentas');
  await expect(figure(page, /^Egresos \(/)).toContainText('S/ 400.00');

  // Por semanas suma lo mismo que el mes: la web repite el criterio del servidor
  await page.getByRole('link', { name: 'Mes', exact: true }).click();
  const weeks = page.getByRole('region', { name: 'Ingresos y egresos por semana' });
  await weeks.getByText('Ver los montos').click();
  const sum = async (column: number) => {
    const cells = await weeks.locator(`tbody td:nth-child(${column})`).allInnerTexts();
    return cells.reduce((total, text) => total + Number(text.replaceAll(',', '')), 0);
  };
  await expect.poll(() => sum(2)).toBe(2000);
  expect(await sum(3)).toBe(400);
  await page.getByRole('combobox', { name: 'Cuenta' }).selectOption('Visa');
  await expect.poll(() => sum(3)).toBe(100);
  await page.getByRole('combobox', { name: 'Cuenta' }).selectOption('Todas las cuentas');
  await expect(figure(page, /^Egresos \(/)).toContainText('S/ 400.00');

  // El CSV trae la marca que Excel necesita, una sola vez, y también lo que no suma
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Exportar CSV' }).click(),
  ]);
  const csv = readFileSync(await file.path(), 'utf8');
  expect(csv.lastIndexOf('\ufeff')).toBe(0);
  expect(csv).toContain('Año nuevo');
  expect(csv.trim().split('\n')).toHaveLength(5);

  // Con la app en inglés sale en inglés, y se puede volver a cargar: reconoce los cuatro movimientos
  await page.goto('/settings');
  await page.getByRole('radio', { name: 'English' }).click();
  await expect(page.getByRole('heading', { name: 'Appearance' })).toBeVisible();
  await page.goto('/reports');
  const [english] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Export CSV' }).click(),
  ]);
  expect(english.suggestedFilename()).toMatch(/^transactions-/);
  const text = readFileSync(await english.path(), 'utf8');
  expect(text).toMatch(/^\ufeffdate,type,status,account,/);
  expect(text).toContain(',Expense,Posted,');
  expect(text).not.toMatch(/Egreso|Registrado/);
  await page.goto('/settings/import');
  await page.locator('input[type=file]').setInputFiles({
    ...{ name: 'transactions.csv', mimeType: 'text/csv', buffer: Buffer.from(text) },
  });
  await expect(page.getByText('You already have all of these transactions.')).toBeVisible();
  await page.goto('/settings');
  await page.getByRole('radio', { name: 'Español' }).click();
  await expect(page.getByRole('heading', { name: 'Apariencia' })).toBeVisible();

  // Un fijo en dólares sin tipo de cambio: se escribe en Reportes y entonces suma
  await page.goto('/recurring');
  await page.getByRole('button', { name: '+ Nuevo fijo' }).click();
  await page.getByLabel('Nombre', { exact: true }).fill('Hosting');
  await page.getByLabel('Cuenta', { exact: true }).selectOption({ label: 'Dólares (USD)' });
  await page.getByLabel(/^Monto/).fill('10');
  await page.getByLabel('Día del mes').fill(String(Number(day(1).slice(8))));
  await page.getByLabel('Categoría', { exact: true }).selectOption('Comida');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await closed(page);
  await page.goto('/reports');
  const coming = page.getByRole('region', { name: 'Lo que viene (estimado)' });
  await coming.getByLabel('Tipo de cambio: PEN por 1 USD').fill('3.8');
  await coming.getByRole('button', { name: 'Guardar tipo de cambio' }).click();
  await expect(coming.getByRole('listitem')).toHaveCount(3);
  await expect(coming.getByRole('listitem').nth(1)).toContainText('fijos 38.00');
});
