import { Page, expect, test } from '@playwright/test';
import { registerVerified } from './support';

const closed = (page: Page) => expect(page.getByRole('dialog')).toHaveCount(0);
const today = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(Date.now());

async function account(page: Page, name: string, type: string) {
  await page.getByRole('button', { name: '+ Nueva cuenta' }).click();
  await page.getByLabel('Nombre', { exact: true }).fill(name);
  await page.getByLabel('Tipo', { exact: true }).selectOption(type);
  await page.getByLabel(/^(Saldo inicial|Deuda actual)$/).fill('1000');
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await closed(page);
}

test('importar, ver el gasto en un presupuesto, deshacer y encontrarlo en el historial', async ({
  page,
}) => {
  await registerVerified(page);
  await page.goto('/accounts');
  await account(page, 'Banco', 'SAVINGS');
  await account(page, 'Visa', 'CREDIT_CARD');

  await page.goto('/settings/import');
  const day = today();
  const lines = [
    'fecha,tipo,monto,cuenta,categoría,nota',
    `${day},Egreso,30.00,Banco,Comida,Pan`,
    `${day},Egreso,60.00,Visa,Comida,Cena`,
    `${day},Egreso,5.00,Nadie,Comida,Taxi`,
  ];
  const file = (content: string[]) => ({
    ...{ name: 'banco.csv', mimeType: 'text/csv', buffer: Buffer.from(content.join('\n')) },
  });
  // Un archivo sin sus columnas dice cuál falta
  await page.locator('input[type=file]').setInputFiles(file(['fecha,monto', `${day},5`]));
  await expect(page.getByText(/falta «cuenta»/)).toBeVisible();
  await page.locator('input[type=file]').setInputFiles(file(lines));
  await expect(page.getByText('La cuenta «Nadie» no existe')).toBeVisible();
  await page.getByRole('button', { name: 'Importar 2 movimientos' }).click();
  await expect(page.getByRole('heading', { name: 'Se importaron 2 movimientos' })).toBeVisible();
  const imported = page.url();

  // Otra vez el mismo: ya los tiene
  await page.getByRole('link', { name: 'Importar otro archivo' }).click();
  await page.locator('input[type=file]').setInputFiles(file(lines.slice(0, 3)));
  await expect(page.getByText('Ya tienes registrados todos estos movimientos.')).toBeVisible();

  // Lo comprado con la Visa cuenta en Comida aunque no se haya pagado la tarjeta
  await page.goto('/budgets');
  await page.getByRole('button', { name: 'Poner límite a Comida' }).click();
  await page.getByLabel(/^Límite del mes/).fill('100');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await closed(page);
  const limits = page.getByRole('list', { name: 'Límites' });
  await expect(limits).toContainText('S/ 90.00 de S/ 100.00');
  await page.getByRole('link', { name: 'Mes siguiente' }).click();
  await page.getByRole('button', { name: /^Copiar los de/ }).click();
  await expect(limits).toContainText('S/ 0.00 de S/ 100.00');

  await page.goto(imported);
  await page.getByRole('button', { name: 'Deshacer importación' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Deshacer importación' }).click();
  await expect(page.getByRole('heading', { name: 'Esta importación se deshizo' })).toBeVisible();
  await page.goto('/budgets');
  await expect(limits).toContainText('S/ 0.00 de S/ 100.00');

  await page.goto('/settings/history');
  const main = page.getByRole('main');
  await expect(main).toContainText('Ana deshizo la importación de «banco.csv»');
  await expect(main).toContainText('Ana importó 2 movimientos de «banco.csv»');
  await expect(main).toContainText('Ana puso el límite de «Comida»');
  await expect(main).toContainText('Ana creó la cuenta «Visa»');
  await page.getByLabel('Qué cambios ver').selectOption('Cuentas');
  await expect(main.getByRole('listitem')).toHaveCount(2);
});

test('un límite con categoría nueva, corregir un gasto y ponerse un nombre: todo sale en el historial', async ({
  page,
}) => {
  await registerVerified(page, 'Mi cuenta');
  await page.goto('/accounts');
  await account(page, 'Banco', 'SAVINGS');

  await page.goto('/budgets');
  await page.getByRole('button', { name: '+ Nuevo límite' }).click();
  await page.getByLabel('Categoría', { exact: true }).selectOption('+ Crear categoría…');
  await page.getByLabel('Nombre de la nueva categoría').fill('Gym');
  await page.getByLabel(/^Límite del mes/).fill('80');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await closed(page);
  await expect(page.getByRole('list', { name: 'Límites' })).toContainText('Gym');

  await page.goto('/settings/import');
  await page.locator('input[type=file]').setInputFiles({
    ...{ name: 'uno.csv', mimeType: 'text/csv' },
    buffer: Buffer.from(
      `fecha,tipo,monto,cuenta,categoría,nota\n${today()},Egreso,30.00,Banco,Gym,Pase`,
    ),
  });
  await page.getByRole('button', { name: /^Importar 1 movimiento/ }).click();
  await expect(page.getByRole('heading', { name: /^Se importó/ })).toBeVisible();
  await page.goto('/week');
  await page.getByRole('button', { name: /Pase/ }).first().click();
  await page.getByLabel(/^Monto/).fill('35');
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await closed(page);

  await page.goto('/settings');
  await page.getByRole('button', { name: 'Cambiar nombre' }).click();
  await page.getByLabel('Tu nombre').fill('Ana Torres');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await closed(page);

  await page.getByRole('link', { name: 'Ver el historial' }).click();
  const main = page.getByRole('main');
  await expect(main).toContainText('Ana Torres cambió un egreso: «Pase»');
  await expect(main).toContainText('S/ 30.00 → S/ 35.00');
  // También lo que hizo antes de cambiárselo
  await expect(main).toContainText('Ana Torres puso el límite de «Gym»');
  await expect(main).not.toContainText('Mi cuenta');
});

test('el ejemplo que se descarga en inglés lo entiende el servidor', async ({ page }) => {
  await registerVerified(page);
  await page.goto('/accounts');
  await account(page, 'Banco', 'SAVINGS');

  await page.goto('/settings');
  await page.getByRole('radio', { name: 'English' }).click();
  await expect(page.getByRole('heading', { name: 'Appearance' })).toBeVisible();
  await page.goto('/settings/import');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download an example' }).click();
  await page.locator('input[type=file]').setInputFiles(await (await download).path());
  await page.getByRole('button', { name: 'Import 2 transactions' }).click();
  await expect(page.getByRole('heading', { name: 'Imported 2 transactions' })).toBeVisible();
});
