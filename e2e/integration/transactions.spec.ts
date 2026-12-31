import { Page, expect, test } from '@playwright/test';
import { register } from './support';

const account = async (
  page: Page,
  name: string,
  type: string,
  opening: string,
  currency = 'PEN',
) => {
  await page.getByRole('button', { name: '+ Nueva cuenta' }).click();
  await page.getByLabel('Nombre', { exact: true }).fill(name);
  await page.getByLabel('Tipo', { exact: true }).selectOption(type);
  await page.getByLabel('Moneda').selectOption(currency);
  await page.getByLabel(/^(Saldo inicial|Deuda actual)$/).fill(opening);
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
};
const save = async (page: Page) => {
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
};
const amount = (page: Page) => page.getByLabel(/^Monto( que sale)?$/);
const add = (page: Page) => page.getByRole('button', { name: '+ Nuevo movimiento' }).click();

test('movimientos contra el servidor real', async ({ page }) => {
  await register(page);
  await page.goto('/accounts');
  await account(page, 'Banco', 'SAVINGS', '1000');
  await account(page, 'Dólares', 'SAVINGS', '100', 'USD');
  await account(page, 'Visa', 'CREDIT_CARD', '300');
  const row = (name: string) =>
    page
      .getByRole('region', { name: 'Efectivo, bancos y ahorro' })
      .getByRole('listitem')
      .filter({ hasText: name });
  const latest = page.getByRole('region', { name: 'Últimos movimientos' }).getByRole('listitem');

  // Pagar la tarjeta: baja la deuda y el saldo de donde sale
  await page.getByRole('button', { name: 'Pagar Visa' }).click();
  await expect(amount(page)).toHaveValue('300.00');
  await page.getByLabel('Desde').selectOption('Banco');
  await amount(page).fill('100');
  await save(page);
  await expect(row('Banco')).toContainText('900.00');
  await expect(page.getByRole('region', { name: 'Tarjetas de crédito' })).toContainText('200.00');

  // Más de lo que hay: no se guarda
  await page.goto('/summary');
  await add(page);
  await amount(page).fill('900.01');
  await page.getByLabel('Cuenta', { exact: true }).selectOption('Banco');
  await page.getByLabel('Categoría', { exact: true }).selectOption({ index: 1 });
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page.getByText('En «Banco» tienes S/ 900.00: no alcanza.')).toBeVisible();
  await page.getByRole('button', { name: 'Cancelar' }).click();

  // Un egreso en dólares: la primera vez no hay tipo de cambio que proponer
  await add(page);
  await amount(page).fill('10');
  await page.getByLabel('Cuenta', { exact: true }).selectOption('Dólares (USD)');
  await page.getByLabel('Categoría', { exact: true }).selectOption({ index: 1 });
  await page.getByLabel('Nota (opcional)').fill('Netflix');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page.getByText('Escribe el tipo de cambio, como 3.74.')).toBeVisible();
  await page.getByLabel(/Tipo de cambio/).fill('3.74');
  await save(page);
  await expect(latest.first()).toContainText('Netflix');

  // La segunda lo propone, y avisa de que parece repetido
  await add(page);
  await amount(page).fill('10');
  await page.getByLabel('Cuenta', { exact: true }).selectOption('Dólares (USD)');
  await expect(page.getByLabel(/Tipo de cambio/)).toHaveValue('3.74');
  await page.getByLabel('Categoría', { exact: true }).selectOption({ index: 1 });
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page.getByText(/^Ya anotaste un egreso/)).toBeVisible();
  await page.getByRole('button', { name: 'Cancelar' }).click();

  // Otro tipo de cambio el mismo día: desde ahora se propone ese
  await add(page);
  await amount(page).fill('1');
  await page.getByLabel('Cuenta', { exact: true }).selectOption('Dólares (USD)');
  await page.getByLabel(/Tipo de cambio/).fill('3.80');
  await page.getByLabel('Categoría', { exact: true }).selectOption({ index: 1 });
  await save(page);
  await add(page);
  await page.getByLabel('Cuenta', { exact: true }).selectOption('Dólares (USD)');
  await expect(page.getByLabel(/Tipo de cambio/)).toHaveValue('3.8');
  await page.getByRole('button', { name: 'Cancelar' }).click();

  // La respuesta se pierde después de guardar: reintentar no lo duplica
  await add(page);
  await amount(page).fill('55');
  await page.getByLabel('Cuenta', { exact: true }).selectOption('Banco');
  await page.getByLabel('Categoría', { exact: true }).selectOption({ index: 1 });
  await page.getByLabel('Nota (opcional)').fill('Una sola vez');
  await page.route(
    '**/api/v1/transactions',
    async (route) => {
      await route.fetch();
      await route.abort();
    },
    { times: 1 },
  );
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page.getByText('No se pudo conectar con el servidor')).toBeVisible();
  await save(page);
  await expect(latest.filter({ hasText: 'Una sola vez' })).toHaveCount(1);

  // De dólares a soles: el tipo de cambio sale de los dos montos
  await add(page);
  await page.getByRole('radio', { name: 'Transferir' }).check();
  await amount(page).fill('20');
  await page.getByLabel('Desde').selectOption('Dólares (USD)');
  await page.getByLabel('Hacia').selectOption('Banco');
  await page.getByLabel('Monto que entra').fill('76');
  await save(page);
  await expect(latest.filter({ hasText: 'Dólares (USD) → Banco' })).toHaveCount(1);

  // Un pendiente, que después se marca como pagado al editarlo
  await add(page);
  await amount(page).fill('41.30');
  await page.getByLabel('Cuenta', { exact: true }).selectOption('Banco');
  await page.getByLabel('Categoría', { exact: true }).selectOption('+ Crear categoría…');
  await page.getByLabel('Nombre de la nueva categoría').fill('Recibos de casa');
  await page.getByLabel('Nota (opcional)').fill('Agua');
  await page.getByRole('checkbox', { name: /Pendiente/ }).check();
  await save(page);
  const pending = page.getByRole('region', { name: 'Pendientes' });
  await expect(pending).toContainText('Agua');
  await expect(pending).toContainText('Recibos de casa');
  await pending.getByRole('button', { name: /^Agua.*Toca para confirmar/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Marcar como pagado' }).click();
  await expect(page.getByText('Marcado como pagado.')).toBeVisible();
  await expect(latest.filter({ hasText: 'Agua' })).toHaveCount(1);
  await expect(pending).toHaveCount(0);

  // Eliminar y deshacer
  await latest.getByRole('button', { name: /^Editar Netflix/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Eliminar' }).click();
  await page
    .getByRole('dialog', { name: '¿Eliminar este movimiento?' })
    .getByRole('button', { name: 'Eliminar' })
    .click();
  // Con un cuadro abierto lo de detrás no se encuentra: sin esperar a que se cierre, parecería ya eliminado
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(latest.filter({ hasText: 'Netflix' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Deshacer' }).click();
  await expect(page.getByText('Movimiento recuperado.')).toBeVisible();
  await expect(latest.filter({ hasText: 'Netflix' })).toHaveCount(1);

  // Egresos: pago de la tarjeta 100 + Banco 55 y 41.30 + dólares 37.40 y 3.80. Las transferencias propias no cuentan
  await page.goto('/summary');
  await expect(page.getByText('Egresos', { exact: true }).locator('..')).toContainText('237.50');
  const bars = page.getByRole('region', { name: 'Gastos por categoría' });
  await expect(bars.getByRole('listitem').filter({ hasText: 'Pago de tarjetas' })).toContainText(
    '100.00',
  );
  await page.getByRole('link', { name: 'Ver por semanas' }).click();
  await expect(page.getByText('Egresos', { exact: true }).locator('..')).toContainText('237.50');
  await expect(page.getByRole('button', { name: /^Editar Una sola vez/ })).toBeVisible();
  await expect(page.getByText('Pago de tarjeta', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Mes', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Semanas del mes' })).toContainText('237.50');

  // 900 − 55 + 76 − 41.30, y 100 − 10 − 1 − 20
  await page.goto('/accounts');
  await expect(row('Banco')).toContainText('879.70');
  await expect(row('Dólares')).toContainText('69.00');
  // El tipo de cambio recordado también sirve para sumar la cuenta en dólares
  await expect(page.getByText(/El total no incluye/)).toHaveCount(0);
});
