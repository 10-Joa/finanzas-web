import { Page, expect, test } from '@playwright/test';
import { register } from './support';

/** El saldo de una cuenta, en Cuentas. */
const balance = (page: Page, name: string) =>
  page
    .getByRole('region', { name: 'Efectivo, bancos y ahorro' })
    .getByRole('listitem')
    .filter({ hasText: name });
const row = (page: Page, name: string) => page.getByRole('listitem').filter({ hasText: name });
const day = (offset: number) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(
    Date.now() + offset * 86_400_000,
  );

async function account(page: Page, name: string, amount: string): Promise<void> {
  await page.getByRole('button', { name: '+ Nueva cuenta' }).click();
  await page.getByLabel('Nombre', { exact: true }).fill(name);
  await page.getByLabel('Saldo inicial').fill(amount);
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

test('una compra en cuotas: crear, pagar con la tarjeta, marcar a mano, deshacer y eliminar', async ({
  page,
}) => {
  await register(page);
  await page.goto('/accounts');
  await account(page, 'Banco', '1000');
  await page.getByRole('button', { name: '+ Nueva cuenta' }).click();
  await page.getByLabel('Nombre', { exact: true }).fill('Visa');
  await page.getByLabel('Tipo', { exact: true }).selectOption('CREDIT_CARD');
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // Crear el plan: el servidor calcula lo mismo que se enseñó. La respuesta se pierde y reintentar no lo duplica
  await page.goto('/installments');
  await page.getByRole('button', { name: '+ Nueva compra en cuotas' }).click();
  // El cuadro pone aquí el cursor al abrirse: sin esperarlo, lo que se escribe después puede caer en este campo
  await expect(page.getByLabel('Qué compraste')).toBeFocused();
  await page.getByLabel('Qué compraste').fill('Celular');
  await page.getByLabel(/Monto total/).fill('3400');
  await page.getByLabel('N.º de cuotas').fill('6');
  await page.getByLabel('Primera cuota').fill(day(0));
  await page.getByLabel('Categoría', { exact: true }).selectOption('Comida');
  await expect(page.getByRole('status').filter({ hasText: 'Cuota estimada' })).toContainText(
    '566.65',
  );
  await page.route(
    '**/api/v1/installment-plans',
    async (route) => {
      await route.fetch();
      await route.abort();
    },
    { times: 1 },
  );
  await page.getByRole('button', { name: 'Crear plan' }).click();
  await expect(page.getByText('No se pudo conectar con el servidor')).toBeVisible();
  await page.getByRole('button', { name: 'Crear plan' }).click();
  await expect(page.getByText('Plan creado.')).toBeVisible();
  await expect(page.getByRole('link', { name: /pagadas/ })).toHaveCount(1);
  const rows = page.getByRole('region', { name: /^Cronograma/ }).getByRole('listitem');
  await expect(rows).toHaveCount(6);
  await expect(rows.first()).toContainText('566.67');
  await expect(rows.last()).toContainText('566.65');
  await expect(page.getByText('Debes en tarjetas').locator('..')).toContainText('3,400.00');

  // La cuota va dentro del pago de la tarjeta: un solo movimiento, por el total
  await page.goto('/accounts');
  await page.getByRole('button', { name: 'Pagar Visa' }).click();
  await expect(page.getByRole('checkbox', { name: /Celular · cuota 1 de 6/ })).toBeChecked();
  await expect(page.getByLabel('Monto', { exact: true })).toHaveValue('566.67');
  await page.getByLabel('Desde').selectOption('Banco');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page.getByText('Movimiento guardado.')).toBeVisible();
  await expect(balance(page, 'Banco')).toContainText('433.33');
  await page.goto('/installments');
  await expect(rows.first()).toContainText('Pagada');
  await expect(rows.nth(1)).toContainText('Pendiente');
  await expect(page.getByText('Debes en tarjetas').locator('..')).toContainText('2,833.33');

  // A mano y con interés: no mueve dinero, y lo de más sube la deuda
  await page.getByRole('button', { name: 'Marcar pagada la cuota 2' }).click();
  await page.getByLabel(/Cuánto cobró el banco/).fill('580');
  await page.getByRole('button', { name: 'Marcar como pagada', exact: true }).click();
  await expect(page.getByText('Cuota marcada como pagada.')).toBeVisible();
  await expect(rows.nth(1)).toContainText('580.00');
  await expect(page.getByText('Debes en tarjetas').locator('..')).toContainText('2,846.66');

  // En el mes cuenta una vez: el pago, no la compra ni la cuota marcada
  await page.goto('/summary');
  await expect(page.getByText('Egresos', { exact: true }).first().locator('..')).toContainText(
    '566.67',
  );
  const latest = page.getByRole('region', { name: 'Últimos movimientos' }).getByRole('listitem');
  await expect(latest).toHaveCount(1);
  await expect(latest.filter({ hasText: 'Pago de Visa' })).toContainText('−566.67');
  await page.goto('/week');
  await expect(page.getByRole('button', { name: /^Editar Pago de Visa/ })).toBeVisible();
  // La compra no está entre los movimientos: va aparte, con las de tarjeta
  const purchase = page.getByRole('button', { name: /^Editar Celular/ });
  await expect(purchase).toHaveCount(1);
  await expect(
    page
      .getByRole('region', { name: 'Compras con tarjeta de esta semana' })
      .getByRole('button', { name: /^Editar Celular/ }),
  ).toBeVisible();
  await page.getByRole('link', { name: /^Visa \(/ }).click();
  await expect(page.getByRole('button', { name: /^Editar Celular/ })).toBeVisible();

  // Volver a pendiente quita el interés; borrar el pago devuelve el dinero y reabre su cuota
  await page.goto('/installments');
  await page.getByRole('button', { name: 'Marcar pendiente la cuota 2' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Volver a pendiente' }).click();
  await expect(page.getByText('La cuota vuelve a estar pendiente.')).toBeVisible();
  await expect(page.getByText('Debes en tarjetas').locator('..')).toContainText('2,833.33');
  await page.goto('/summary');
  await page.getByRole('button', { name: /^Editar Pago de Visa/ }).click();
  await page.getByRole('button', { name: 'Eliminar', exact: true }).click();
  await page
    .getByRole('dialog', { name: '¿Eliminar este movimiento?' })
    .getByRole('button', { name: 'Eliminar' })
    .click();
  // Con el cuadro abierto lo de detrás no se encuentra: hay que esperar a que se borre
  await expect(page.getByText('Movimiento eliminado.')).toBeVisible();
  await expect(latest).toHaveCount(0);
  await page.goto('/accounts');
  await expect(balance(page, 'Banco')).toContainText('1,000.00');
  await page.goto('/installments');
  await expect(rows.first()).not.toContainText('Pagada');
  await page.getByRole('button', { name: 'Eliminar plan' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Eliminar plan' }).click();
  await expect(page.getByText('Aún no tienes compras en cuotas')).toBeVisible();
});

test('un fijo que toca hoy lo anota el servidor, una sola vez', async ({ page }) => {
  await register(page);
  await page.goto('/accounts');
  await account(page, 'Banco', '1000');
  await page.goto('/recurring');
  await page.getByRole('button', { name: '+ Nuevo fijo' }).click();
  await page.getByLabel('Nombre', { exact: true }).fill('Internet');
  await page.getByLabel(/^Monto/).fill('90');
  await page.getByLabel('Día del mes').fill(String(Number(day(0).slice(8))));
  await page.getByLabel('Categoría', { exact: true }).selectOption('Comida');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page.getByText('Ya sale en el Resumen y en Semana.')).toBeVisible();
  // Sin recargar la página: se ve al momento y pasa solo a Pendientes
  await page.getByRole('link', { name: 'Resumen' }).first().click();
  const pending = page.getByRole('region', { name: 'Pendientes' });
  await expect(page.locator('main')).toContainText('Internet');
  await expect(pending).toContainText('Internet', { timeout: 30_000 });
  // Si se anotó justo entre las dos respuestas, sale en los dos sitios hasta que la página vuelve a pedirlos, a los 10 s
  await expect(page.getByText('Se anota en un minuto')).toHaveCount(0, { timeout: 15_000 });

  // Pausar, reactivar (ese mes ya se anotó: sigue en el próximo) y eliminar
  await page.goto('/recurring');
  await page.getByRole('button', { name: 'Pausar Internet' }).click();
  await expect(row(page, 'Internet')).toContainText('En pausa');
  await page.getByRole('button', { name: 'Reactivar Internet' }).click();
  await expect(row(page, 'Internet')).toContainText('Próximo:');
  await page.getByRole('button', { name: 'Eliminar Internet' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Eliminar' }).click();
  await expect(page.getByText('Aún no tienes gastos ni ingresos fijos')).toBeVisible();
  await page.goto('/summary');
  await expect(page.getByRole('region', { name: 'Pendientes' }).getByRole('listitem')).toHaveCount(
    1,
  );

  // Un sueldo que toca hoy pero llegó ayer: se confirma con su día de verdad
  await page.goto('/recurring');
  await page.getByRole('button', { name: '+ Nuevo fijo' }).click();
  await page.getByRole('radio', { name: 'Ingreso' }).check();
  await page.getByLabel('Nombre', { exact: true }).fill('Mi sueldo');
  await page.getByLabel(/^Monto/).fill('4000');
  await page.getByLabel('Día del mes').fill(String(Number(day(0).slice(8))));
  await page.getByLabel('Categoría', { exact: true }).selectOption('Sueldo');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await page.getByRole('link', { name: 'Resumen' }).first().click();
  await pending
    .getByRole('button', { name: /^Mi sueldo.*Toca para confirmar/ })
    .click({ timeout: 30_000 });
  await page.getByLabel('Día en que lo recibiste').fill(day(-1));
  await page.getByRole('dialog').getByRole('button', { name: 'Marcar como recibido' }).click();
  await expect(page.getByText('Marcado como recibido.')).toBeVisible();
  await expect(pending).not.toContainText('Mi sueldo');
  await page.goto('/accounts');
  await expect(balance(page, 'Banco')).toContainText('5,000.00');

  // Uno que toca dentro de 3 días y llegó hoy: ese mes no vuelve a salir, y sigue siendo editable
  await page.goto('/recurring');
  await page.getByRole('button', { name: '+ Nuevo fijo' }).click();
  await page.getByRole('radio', { name: 'Ingreso' }).check();
  await page.getByLabel('Nombre', { exact: true }).fill('Bono');
  await page.getByLabel(/^Monto/).fill('200');
  await page.getByLabel('Día del mes').fill(String(Number(day(3).slice(8))));
  await page.getByLabel('Categoría', { exact: true }).selectOption('Sueldo');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(row(page, 'Bono')).toContainText('Próximo:');
  const before = await row(page, 'Bono').innerText();
  await page.goto(`/week?date=${day(3)}`);
  await page.getByRole('button', { name: /^Bono.*Toca si ya lo recibiste/ }).click();
  await page.getByLabel(/^Monto/).fill('250');
  await page.getByRole('dialog').getByRole('button', { name: 'Marcar como recibido' }).click();
  await expect(page.getByText('Marcado como recibido.')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Bono.*Toca si ya lo recibiste/ })).toHaveCount(0);
  await page.goto('/recurring');
  await expect(row(page, 'Bono')).toContainText('Próximo:');
  expect(await row(page, 'Bono').innerText()).not.toBe(before);
  await page.goto('/week');
  await page.getByRole('button', { name: /^Editar Bono/ }).click();
  await page.getByLabel(/^Monto/).fill('240');
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(page.getByText('Cambios guardados.')).toBeVisible();
  await page.goto('/accounts');
  await expect(balance(page, 'Banco')).toContainText('5,240.00');
});
