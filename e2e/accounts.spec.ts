import { Page, expect, test } from '@playwright/test';
import { WORKSPACE, expectSound, ok, problem, signedIn } from './support';

const BASE = { type: 'SAVINGS', currency: 'PEN', openingBalance: 0, archived: false };
const ACCOUNTS = [
  { ...BASE, id: 'a-1', name: 'Efectivo', type: 'CASH', openingBalance: 200 },
  { ...BASE, id: 'a-2', name: 'Interbank' },
  { ...BASE, id: 'a-3', name: 'Dólares', currency: 'USD' },
  {
    ...BASE,
    id: 'c-1',
    name: 'Visa BCP',
    type: 'CREDIT_CARD',
    openingBalance: -850,
    creditLimit: 3000,
    closingDay: 20,
    dueDay: 15,
    paymentUrl: 'https://banco.example/pagar',
  },
  { ...BASE, id: 'x-1', name: 'BCP viejo', archived: true },
];
const BALANCES = [
  { accountId: 'a-1', balance: 280, balanceBase: 280 },
  { accountId: 'a-2', balance: 1300.5, balanceBase: 1300.5 },
  { accountId: 'a-3', balance: 50, currency: 'USD' },
  { accountId: 'c-1', balance: -850, balanceBase: -850, debt: 850 },
];
const DATA = { 'GET /accounts': ok(ACCOUNTS), 'GET /accounts/balances': ok(BALANCES) };
const PREVIEW = {
  transactions: 12,
  affectedAccounts: [{ accountId: 'a-1', name: 'Efectivo', currency: 'PEN', change: 100 }],
};
const TAKEN = problem(422, 'ACCOUNT_NAME_TAKEN', 'Ya existe una cuenta con ese nombre');
const role = (name: string) => ({ 'GET /workspaces': ok([{ ...WORKSPACE, role: name }]) });
const dialog = (page: Page) => page.getByRole('dialog').last();
const sent = (page: Page, method: string, path: string) =>
  page.waitForRequest(
    (request) =>
      request.method() === method && new URL(request.url()).pathname === `/api/v1${path}`,
  );

test('muestra saldos, total y tarjetas', async ({ page }) => {
  await signedIn(page, DATA);
  await page.goto('/accounts');
  const money = page.getByRole('region', { name: 'Efectivo, bancos y ahorro' });
  await expect(money.getByRole('listitem').filter({ hasText: 'Interbank' })).toContainText(
    '1,300.50',
  );
  await expect(money.getByRole('listitem').filter({ hasText: 'Total' })).toContainText(
    'S/ 1,580.50',
  );
  await expect(money).toContainText(
    'El total no incluye «Dólares»: falta el tipo de cambio de USD a PEN.',
  );
  const cards = page.getByRole('region', { name: 'Tarjetas de crédito' });
  await expect(cards).toContainText('S/ 850.00');
  await expect(cards).toContainText('S/ 3,000.00');
  await expect(cards).toContainText('día 20 / día 15');
  await expect(cards.getByRole('img', { name: 'Usaste el 28 % del límite' })).toBeVisible();
  const bank = cards.getByRole('link', { name: /Abrir banco/ });
  await expect(bank).toHaveAttribute('href', 'https://banco.example/pagar');
  await expect(bank).toHaveAttribute('rel', /noopener/);
  await page.getByText('Archivadas (1)').click();
  await expect(page.getByText('BCP viejo')).toBeVisible();
  await expectSound(page);
});

test('sin cuentas invita a crear una, y un fallo se puede reintentar', async ({ page }) => {
  await signedIn(page, { 'GET /accounts': problem(500, 'INTERNAL_ERROR', 'Algo falló') });
  await page.goto('/accounts');
  await expect(page.getByRole('alert')).toContainText('Algo falló');
  await page.route('**/api/v1/accounts?*', ok([]));
  await page.getByRole('button', { name: 'Reintentar' }).click();
  await expect(page.getByRole('heading', { name: 'Aún no tienes cuentas' })).toBeVisible();
});

test('quien solo consulta no ve botones para cambiar nada', async ({ page }) => {
  await signedIn(page, {
    ...DATA,
    ...role('VIEWER'),
    'GET /accounts/c-1/statements': ok([]),
  });
  await page.goto('/accounts');
  await expect(page.getByText('Interbank')).toBeVisible();
  await expect(page.getByRole('button', { name: /Nueva cuenta|Editar/ })).toHaveCount(0);
  await page.getByText('Archivadas (1)').click();
  await expect(page.getByRole('button', { name: /Reactivar|Borrar/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Estado de cuenta de Visa BCP' }).click();
  await expect(dialog(page)).toContainText('Fecha de corte');
  await expect(dialog(page).getByRole('button', { name: 'Guardar' })).toHaveCount(0);
});

test('crear una tarjeta: la deuda se escribe en positivo', async ({ page }) => {
  await signedIn(page, { ...DATA, 'POST /accounts': ok({}, 201) });
  await page.goto('/accounts');
  await page.getByRole('button', { name: '+ Nueva cuenta' }).click();
  await expect(page.getByLabel('Saldo inicial')).toBeVisible();
  await expect(page.getByLabel(/Límite/)).toHaveCount(0);
  await page.getByLabel('Nombre', { exact: true }).fill(' Amex ');
  await page.getByLabel('Tipo', { exact: true }).selectOption('CREDIT_CARD');
  await page.getByLabel('Deuda actual').fill('1,250.40');
  await page.getByLabel(/Límite/).fill('5000');
  await page.getByLabel(/Día de corte/).fill('40');
  await page.getByLabel(/Día de pago/).fill('5');
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await expect(page.getByText('Escribe un día del 1 al 31.')).toBeVisible();
  await expectSound(page);
  await page.getByLabel(/Día de corte/).fill('20');
  const request = sent(page, 'POST', '/accounts');
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  expect((await request).postDataJSON()).toEqual({
    name: 'Amex',
    type: 'CREDIT_CARD',
    currency: 'PEN',
    openingBalance: -1250.4,
    creditLimit: 5000,
    closingDay: 20,
    dueDay: 5,
  });
  await expect(page.getByText('«Amex» está lista.')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('editar sin tocar el saldo no lo envía', async ({ page }) => {
  await signedIn(page, { ...DATA, 'PUT /accounts/c-1': ok({}) });
  await page.goto('/accounts');
  await page.getByRole('button', { name: 'Editar Visa BCP' }).click();
  await expect(page.getByLabel('Deuda inicial')).toHaveValue('850.00');
  await page.getByLabel('Nombre', { exact: true }).fill('Visa');
  const request = sent(page, 'PUT', '/accounts/c-1');
  await page.getByRole('button', { name: 'Guardar' }).click();
  expect((await request).postDataJSON()).toEqual({
    name: 'Visa',
    type: 'CREDIT_CARD',
    currency: 'PEN',
    creditLimit: 3000,
    closingDay: 20,
    dueDay: 15,
    paymentUrl: 'https://banco.example/pagar',
  });
});

test.describe('el nombre es de una cuenta archivada', () => {
  const tryName = async (page: Page, more = {}) => {
    await signedIn(page, { ...DATA, 'POST /accounts': TAKEN, ...more });
    await page.goto('/accounts');
    await page.getByRole('button', { name: '+ Nueva cuenta' }).click();
    await page.getByLabel('Nombre', { exact: true }).fill('bcp VIEJO');
    await page.getByLabel('Tipo', { exact: true }).selectOption('SAVINGS');
    await page.getByRole('button', { name: 'Crear cuenta' }).click();
    await expect(
      page.getByText('Ya tienes «BCP viejo» de ese tipo y moneda, pero está archivada'),
    ).toBeVisible();
  };

  test('se puede reactivar', async ({ page }) => {
    await tryName(page, { 'POST /accounts/x-1/restore': ok({}) });
    await expectSound(page);
    const request = sent(page, 'POST', '/accounts/x-1/restore');
    await page.getByRole('button', { name: 'Reactivarla' }).click();
    await request;
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('se puede usar otro nombre', async ({ page }) => {
    await tryName(page);
    await page.getByLabel('Nombre', { exact: true }).fill('BCP 2');
    await expect(page.getByRole('button', { name: 'Reactivarla' })).toHaveCount(0);
    await page.route('**/api/v1/accounts', ok({}, 201));
    await page.getByRole('button', { name: 'Crear cuenta' }).click();
    await expect(page.getByText('«BCP 2» está lista.')).toBeVisible();
  });

  test('cambiar el tipo también vale: el aviso desaparece', async ({ page }) => {
    await tryName(page);
    await page.getByLabel('Tipo', { exact: true }).selectOption('CREDIT_CARD');
    await expect(page.getByRole('button', { name: 'Reactivarla' })).toHaveCount(0);
  });

  test('se puede borrar la vieja con todo y seguir creando', async ({ page }) => {
    await tryName(page, {
      'GET /accounts/x-1/deletion-preview': ok(PREVIEW),
      'DELETE /accounts/x-1': ok(),
    });
    await page.getByRole('button', { name: 'Borrarla para usar su nombre' }).click();
    await expect(dialog(page)).toContainText('No se puede deshacer');
    await expect(dialog(page)).toContainText('Efectivo: +S/ 100.00');
    await expectSound(page);
    const request = sent(page, 'DELETE', '/accounts/x-1');
    await page.getByRole('button', { name: 'Borrar la cuenta y 12 movimientos' }).click();
    expect((await request).url()).toContain('withTransactions=true');
    await expect(page.getByRole('dialog')).toHaveCount(1);
    await expect(page.getByLabel('Nombre', { exact: true })).toHaveValue('bcp VIEJO');
    await page.route('**/api/v1/accounts', ok({}, 201));
    await page.getByRole('button', { name: 'Crear cuenta' }).click();
    await expect(page.getByText('«bcp VIEJO» está lista.')).toBeVisible();
  });

  test('quien edita sin ser dueño no puede borrarla', async ({ page }) => {
    await tryName(page, role('EDITOR'));
    await expect(page.getByRole('button', { name: 'Reactivarla' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Borrarla/ })).toHaveCount(0);
  });
});

test.describe('eliminar una cuenta', () => {
  const open = async (page: Page, more = {}) => {
    await signedIn(page, {
      ...DATA,
      'GET /accounts/a-2/deletion-preview': ok(PREVIEW),
      'DELETE /accounts/a-2': ok(),
      ...more,
    });
    await page.goto('/accounts');
    await page.getByRole('button', { name: 'Editar Interbank' }).click();
    await page.getByRole('button', { name: 'Eliminar' }).click();
    await expect(page.getByRole('heading', { name: 'Eliminar «Interbank»' })).toBeVisible();
  };

  test('por defecto se archiva', async ({ page }) => {
    await open(page);
    await expect(page.getByRole('radio', { name: /Archivarla/ })).toBeChecked();
    await expectSound(page);
    const request = sent(page, 'DELETE', '/accounts/a-2');
    await page.getByRole('button', { name: 'Archivar', exact: true }).click();
    expect((await request).url()).not.toContain('withTransactions=true');
    await expect(page.getByText('«Interbank» está archivada.')).toBeVisible();
  });

  test('si aparecieron movimientos nuevos, avisa antes de borrar', async ({ page }) => {
    let deleted = 0;
    await open(page, {
      'DELETE /accounts/a-2': (route: Parameters<ReturnType<typeof ok>>[0]) => {
        deleted++;
        return ok()(route);
      },
    });
    await page.getByRole('radio', { name: /Borrarla con sus movimientos/ }).check();
    await page.route('**/a-2/deletion-preview', ok({ ...PREVIEW, transactions: 13 }));
    await page.getByRole('button', { name: 'Borrar la cuenta y 12 movimientos' }).click();
    await expect(dialog(page)).toContainText('Sus movimientos cambiaron: ahora son 13');
    expect(deleted).toBe(0);
    await page.getByRole('button', { name: 'Borrar la cuenta y 13 movimientos' }).click();
    await expect(page.getByText('Borraste «Interbank».')).toBeVisible();
    expect(deleted).toBe(1);
  });

  test('si está en uso, explica por qué no', async ({ page }) => {
    await open(page, {
      'DELETE /accounts/a-2': problem(409, 'ACCOUNT_IN_USE', 'La cuenta se usa en metas activas'),
    });
    await page.getByRole('button', { name: 'Archivar', exact: true }).click();
    await expect(dialog(page).getByText('La cuenta se usa en metas activas')).toBeVisible();
  });

  test('a un editor le dice la verdad si el servidor la archivó', async ({ page }) => {
    await open(page, {
      ...role('EDITOR'),
      'GET /accounts/a-2/deletion-preview': ok({ transactions: 0, affectedAccounts: [] }),
    });
    await expect(page.getByRole('radio')).toHaveCount(0);
    await page.getByRole('button', { name: 'Borrar', exact: true }).click();
    await expect(page.getByText('«Interbank» está archivada.')).toBeVisible();
  });
});

test('estado de cuenta: propone las fechas de siempre y guarda el mes', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-24T15:00:00Z'));
  await signedIn(page, {
    ...DATA,
    'GET /accounts/c-1/statements': ok([
      {
        id: 'e-1',
        period: '2026-11',
        closingDate: '2026-11-21',
        dueDate: '2026-12-16',
        statementAmount: 400,
        paidAt: '2026-12-10T15:00:00Z',
      },
    ]),
    'PUT /accounts/c-1/statements/2026-12': ok({}),
  });
  await page.goto('/accounts');
  await page.getByRole('button', { name: 'Estado de cuenta de Visa BCP' }).click();
  await expect(page.getByLabel('Periodo')).toHaveValue('2026-12');
  await expect(page.getByLabel('Fecha de corte')).toHaveValue('2026-12-20');
  await expect(page.getByLabel('Fecha de pago')).toHaveValue('2027-01-15');
  await expectSound(page);

  await page.getByLabel('Periodo').selectOption('2026-11');
  await expect(page.getByText('Pagado el 10 dic.')).toBeVisible();
  await expect(page.getByLabel(/Monto del estado/)).toHaveValue('400.00');

  await page.getByLabel('Periodo').selectOption('2026-12');
  await page.getByLabel('Fecha de pago').fill('2026-12-01');
  await page.getByLabel(/Monto del estado/).fill('850');
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByText('El pago no puede ser antes del corte.')).toBeVisible();
  await page.getByLabel('Fecha de pago').fill('2027-01-18');
  const request = sent(page, 'PUT', '/accounts/c-1/statements/2026-12');
  await page.getByRole('button', { name: 'Guardar' }).click();
  expect((await request).postDataJSON()).toEqual({
    closingDate: '2026-12-20',
    dueDate: '2027-01-18',
    statementAmount: 850,
  });
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test.describe('tipos de cuenta propios', () => {
  const BOX = { id: 't-1', name: 'Caja' };
  const TYPED = {
    'GET /accounts': ok([
      { ...BASE, id: 'a-1', name: 'Interbank' },
      { ...BASE, id: 'a-2', name: 'Interbank', type: 'CUSTOM', customTypeId: 't-1' },
    ]),
    'GET /accounts/balances': ok([
      { accountId: 'a-1', balance: 10, balanceBase: 10 },
      { accountId: 'a-2', balance: 20, balanceBase: 20 },
    ]),
    'GET /account-types': ok([BOX]),
  };

  test('se crea al crear la cuenta y, si la cuenta falla, no se repite', async ({ page }) => {
    let created = 0;
    await signedIn(page, {
      ...DATA,
      'POST /account-types': (route: Parameters<ReturnType<typeof ok>>[0]) => {
        created++;
        return ok({ id: 't-9', name: 'Inversión' }, 201)(route);
      },
      'POST /accounts': TAKEN,
    });
    await page.goto('/accounts');
    await page.getByRole('button', { name: '+ Nueva cuenta' }).click();
    await page.getByLabel('Nombre', { exact: true }).fill('Fondo');
    await page.getByLabel('Tipo', { exact: true }).selectOption('+ Crear tipo…');
    await page.getByRole('button', { name: 'Crear cuenta' }).click();
    await expect(page.getByText('Escribe el nombre del tipo.')).toBeVisible();
    await expectSound(page);
    await page.getByLabel('Nombre del nuevo tipo').fill(' Inversión ');
    await page.getByRole('button', { name: 'Crear cuenta' }).click();
    await expect(page.getByText('Ya existe una cuenta con ese nombre')).toBeVisible();
    await expect(page.getByLabel('Tipo', { exact: true })).toHaveValue('t-9');
    await page.getByLabel('Nombre', { exact: true }).fill('Fondo 2');
    await page.route('**/api/v1/accounts', ok({}, 201));
    const request = sent(page, 'POST', '/accounts');
    await page.getByRole('button', { name: 'Crear cuenta' }).click();
    expect((await request).postDataJSON()).toEqual({
      name: 'Fondo 2',
      type: 'CUSTOM',
      customTypeId: 't-9',
      currency: 'PEN',
      openingBalance: 0,
    });
    expect(created).toBe(1);
  });

  test('si el nombre del tipo ya existe, lo dice en su campo', async ({ page }) => {
    await signedIn(page, {
      ...TYPED,
      'POST /account-types': problem(422, 'ACCOUNT_TYPE_NAME_TAKEN', 'Ya existe un tipo así'),
    });
    await page.goto('/accounts');
    await page.getByRole('button', { name: '+ Nueva cuenta' }).click();
    await page.getByLabel('Nombre', { exact: true }).fill('Fondo');
    await page.getByLabel('Tipo', { exact: true }).selectOption('+ Crear tipo…');
    await page.getByLabel('Nombre del nuevo tipo').fill('caja');
    await page.getByRole('button', { name: 'Crear cuenta' }).click();
    await expect(page.getByLabel('Nombre del nuevo tipo')).toHaveAccessibleDescription(
      'Ya existe un tipo así',
    );
  });

  test('dos cuentas con el mismo nombre se distinguen al editar y al eliminar', async ({
    page,
  }) => {
    await signedIn(page, {
      ...TYPED,
      'GET /accounts/a-2/deletion-preview': ok({
        transactions: 1,
        affectedAccounts: [{ accountId: 'a-1', name: 'Interbank', currency: 'PEN', change: 5 }],
      }),
    });
    await page.goto('/accounts');
    await page.getByRole('button', { name: 'Editar Interbank, Caja' }).click();
    await expect(page.getByLabel('Tipo', { exact: true })).toHaveValue('t-1');
    await page.getByRole('button', { name: 'Eliminar' }).click();
    await expect(
      page.getByRole('heading', { name: 'Eliminar «Interbank (Caja PEN)»' }),
    ).toBeVisible();
    await page.getByRole('radio', { name: /Borrarla con sus movimientos/ }).check();
    await expect(dialog(page)).toContainText('Interbank (Cuenta de ahorro PEN): +S/ 5.00');
  });

  test('se renombran, y no se borran si están en uso', async ({ page }) => {
    await signedIn(page, {
      ...TYPED,
      'PUT /account-types/t-1': ok({ ...BOX, name: 'Cofre' }),
      'DELETE /account-types/t-1': problem(409, 'ACCOUNT_TYPE_IN_USE', 'Hay cuentas de este tipo'),
    });
    await page.goto('/accounts');
    await page.getByText('Tipos de cuenta que creaste (1)').click();
    await expect(page.getByText('1 cuenta', { exact: true })).toBeVisible();
    await expectSound(page);
    await page.getByRole('button', { name: 'Cambiar nombre del tipo Caja' }).click();
    await page.getByLabel('Nombre', { exact: true }).fill('Cofre');
    const request = sent(page, 'PUT', '/account-types/t-1');
    await page.getByRole('button', { name: 'Guardar' }).click();
    expect((await request).postDataJSON()).toEqual({ name: 'Cofre' });
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.getByRole('button', { name: 'Borrar el tipo Caja' }).click();
    await dialog(page).getByRole('button', { name: 'Borrar', exact: true }).click();
    await expect(dialog(page).getByText('Hay cuentas de este tipo')).toBeVisible();
  });
});
