import { expect, test } from '@playwright/test';
import { register } from './support';

test('cuentas y categorías contra el servidor real', async ({ page }) => {
  await register(page);
  await page.goto('/accounts');

  const create = async (name: string, amount: string) => {
    await page.getByRole('button', { name: '+ Nueva cuenta' }).click();
    await page.getByLabel('Nombre', { exact: true }).fill(name);
    await page.getByLabel('Saldo inicial').fill(amount);
    await page.getByRole('button', { name: 'Crear cuenta' }).click();
  };
  await create('Interbank', '100');
  await create('Ahorros', '50.25');
  const money = page.getByRole('region', { name: 'Efectivo, bancos y ahorro' });
  await expect(money.getByRole('listitem').filter({ hasText: 'Total' })).toContainText('150.25');

  // Una tarjeta con su deuda y el estado de cuenta de este mes
  await page.getByRole('button', { name: '+ Nueva cuenta' }).click();
  await page.getByLabel('Nombre', { exact: true }).fill('Visa');
  await page.getByLabel('Tipo', { exact: true }).selectOption('CREDIT_CARD');
  await page.getByLabel('Deuda actual', { exact: true }).fill('850');
  await page.getByLabel(/Límite/).fill('1000');
  await page.getByLabel(/Día de corte/).fill('20');
  await page.getByLabel(/Día de pago/).fill('15');
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await expect(page.getByRole('img', { name: 'Usaste el 85 % del límite' })).toBeVisible();
  await page.getByRole('button', { name: 'Estado de cuenta de Visa' }).click();
  await page.getByLabel(/Monto del estado/).fill('850');
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByText('Estado de cuenta guardado.')).toBeVisible();
  await page.getByRole('button', { name: 'Estado de cuenta de Visa' }).click();
  await expect(page.getByLabel(/Monto del estado/)).toHaveValue('850.00');
  await page.getByRole('button', { name: 'Cancelar' }).click();

  // Una transferencia: aún no hay pantalla para registrarla
  // Sin nada en camino: si no, puede ser una de antes de recargar, con una credencial que ya no vale
  await page.waitForLoadState('networkidle');
  const sent = page.waitForRequest('**/api/v1/accounts/balances');
  await page.reload();
  const headers = (await sent).headers();
  const api = new URL((await sent).url()).origin + '/api/v1';
  const auth = {
    authorization: headers['authorization'],
    'x-workspace-id': headers['x-workspace-id'],
  };
  const accounts = (await (
    await page.request.get(`${api}/accounts`, { headers: auth })
  ).json()) as { id: string; name: string }[];
  const id = (name: string) => accounts.find((account) => account.name === name)?.id;
  const transfer = await page.request.post(`${api}/transactions`, {
    headers: { ...auth, 'idempotency-key': crypto.randomUUID() },
    data: {
      type: 'TRANSFER',
      date: '2026-01-15',
      amount: 30,
      accountId: id('Interbank'),
      toAccountId: id('Ahorros'),
    },
  });
  expect(transfer.status(), await transfer.text()).toBe(201);

  // Un retiro de cajero desde Cuentas: se ve en las dos, con lo que salió y lo que entró
  await page.reload();
  await page.getByRole('button', { name: 'Mover dinero' }).click();
  await page.getByLabel('Monto').fill('20');
  await page.getByLabel('Desde').selectOption('Ahorros');
  await page.getByLabel('Hacia').selectOption('Interbank');
  await page.getByLabel('Nota (opcional)').fill('Retiro de cajero');
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Últimos movimientos' })).toContainText(
    'Ahorros → Interbank',
  );
  const movements = page.getByRole('region', { name: 'Movimientos' }).getByRole('listitem');
  await page.getByRole('link', { name: /^Movimientos de Ahorros/ }).click();
  await expect(movements).toHaveCount(2);
  await expect(movements.first()).toContainText('−20.00');
  await expect(movements.last()).toContainText('+30.00');
  await page.getByRole('link', { name: 'Todas las cuentas' }).click();
  await page.getByRole('link', { name: /^Movimientos de Interbank/ }).click();
  await expect(movements.first()).toContainText('+20.00');
  // Se deshace para seguir con los mismos saldos
  await page.getByRole('button', { name: /^Editar Retiro de cajero/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Eliminar' }).click();
  await page
    .getByRole('dialog', { name: '¿Eliminar este movimiento?' })
    .getByRole('button', { name: 'Eliminar' })
    .click();
  await expect(movements).toHaveCount(1);
  await page.goto('/accounts');

  // Corregir el saldo: queda en lo escrito, aunque la cuenta ya tenga movimientos
  const correct = async (from: string, to: string) => {
    await page.getByRole('button', { name: 'Editar Ahorros' }).click();
    await expect(page.getByLabel('Saldo actual')).toHaveValue(from);
    await page.getByLabel('Saldo actual').fill(to);
    await page.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(money.getByRole('listitem').filter({ hasText: 'Ahorros' })).toContainText(to);
  };
  const before = await money
    .getByRole('listitem')
    .filter({ hasText: 'Ahorros' })
    .locator('strong')
    .innerText();
  await correct(before, '12.34');
  await correct('12.34', before);

  // Archivar, y volver a pedir el mismo nombre
  await page.getByRole('button', { name: 'Editar Interbank' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Eliminar' }).click();
  await page.getByRole('button', { name: 'Archivar', exact: true }).click();
  await expect(page.getByText('Archivadas (1)')).toBeVisible();
  await create('interbank', '500');
  await page.getByRole('button', { name: 'Borrarla para usar su nombre' }).click();
  await expect(page.getByRole('dialog').last()).toContainText('Ahorros: −S/ 30.00');
  await page.getByRole('button', { name: 'Borrar la cuenta y 1 movimiento' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(1);
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await expect(money.getByRole('listitem').filter({ hasText: 'Total' })).toContainText('550.25');
  await expect(page.getByText(/^Archivadas/)).toHaveCount(0);

  // El mismo nombre con un tipo propio, y sin él ya no se puede repetir
  await page.getByRole('button', { name: '+ Nueva cuenta' }).click();
  await page.getByLabel('Nombre', { exact: true }).fill('Interbank');
  await page.getByLabel('Tipo', { exact: true }).selectOption('+ Crear tipo…');
  await page.getByLabel('Nombre del nuevo tipo').fill('Inversión');
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await expect(page.getByRole('button', { name: 'Editar Interbank, Inversión' })).toBeVisible();
  await create('INTERBANK', '1');
  await expect(page.getByText('Ya existe una cuenta con ese nombre, tipo y moneda')).toBeVisible();
  await page.getByRole('button', { name: 'Cancelar' }).click();
  await page.getByRole('button', { name: 'Editar Interbank, Inversión' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Eliminar' }).click();
  await page.getByRole('button', { name: 'Borrar', exact: true }).click();
  await page.getByText('Tipos de cuenta que creaste (1)').click();
  await page.getByRole('button', { name: 'Borrar el tipo Inversión' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Borrar', exact: true }).click();
  await expect(page.getByText(/Tipos de cuenta que creaste/)).toHaveCount(0);

  // Categorías
  await page.goto('/settings/categories');
  for (const [name, parent] of [
    ['Mascotas', ''],
    ['Veterinario', 'Mascotas'],
  ]) {
    await page.getByRole('button', { name: '+ Nueva categoría' }).click();
    await page.getByLabel('Nombre', { exact: true }).fill(name);
    if (parent) await page.getByLabel('Dentro de').selectOption(parent);
    await page.getByRole('button', { name: 'Crear categoría' }).click();
    await expect(page.getByRole('button', { name: `Editar ${name}` })).toBeVisible();
  }
  await page.getByRole('button', { name: 'Eliminar Mascotas' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Eliminar' }).click();
  await expect(page.getByRole('button', { name: 'Editar Veterinario' })).toHaveCount(0);
});
