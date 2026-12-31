import { Page, expect, test } from '@playwright/test';
import { Answer, WORKSPACE, expectSound, ok, problem, signedIn } from './support';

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
const DATA = {
  'GET /accounts': ok(ACCOUNTS),
  'GET /accounts/balances': ok(BALANCES),
  'GET /accounts/c-1/card-months': ok([]),
};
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

const MOVE = {
  ...{ type: 'TRANSFER', status: 'POSTED', currency: 'PEN', projectId: undefined },
  ...{ createdAt: '2026-12-20T10:00:00Z', createdBy: 'p-1', version: 0 },
};
const CASH_OUT = {
  ...{ ...MOVE, id: 't-1', date: '2026-12-20', amount: 100, note: 'Retiro de cajero' },
  ...{ accountId: 'a-2', toAccountId: 'a-1' },
};
const MARKET = {
  ...{ ...MOVE, id: 't-2', date: '2026-11-10', amount: 30, note: 'Mercado', type: 'EXPENSE' },
  accountId: 'a-1',
};
const BOUGHT_USD = {
  ...{ ...MOVE, id: 't-3', date: '2026-11-02', amount: 200, toAmount: 50 },
  ...{ accountId: 'a-2', toAccountId: 'a-3' },
};
/** Como el servidor: los de esa cuenta, de cualquiera de los dos lados. */
const listed: Answer = (route) => {
  const query = new URL(route.request().url()).searchParams;
  const account = query.get('accountId');
  const mine = [CASH_OUT, MARKET, BOUGHT_USD].filter(
    (one) => !account || [one.accountId, 'toAccountId' in one && one.toAccountId].includes(account),
  );
  return ok({ items: query.get('status') === 'PLANNED' ? [] : mine })(route);
};
const MOVED = { ...DATA, 'GET /transactions': listed };

test('mover dinero desde Cuentas: un retiro de cajero no es un gasto', async ({ page }) => {
  await signedIn(page, { ...MOVED, 'POST /transactions': ok(CASH_OUT, 201) });
  await page.goto('/accounts');
  const latest = page.getByRole('region', { name: 'Últimos movimientos' });
  await expect(latest.getByRole('listitem')).toHaveCount(3);
  await expect(latest.getByRole('listitem').first()).toContainText('Interbank → Efectivo');
  await expect(latest.getByRole('listitem').first()).toContainText('Transferencia');
  await expectSound(page);
  await page.getByRole('button', { name: 'Mover dinero' }).click();
  await expect(dialog(page)).toContainText('no cuenta como');
  await expect(dialog(page).getByRole('radio')).toHaveCount(0);
  await dialog(page).getByLabel('Monto').fill('100');
  await dialog(page).getByLabel('Desde').selectOption('Interbank');
  await dialog(page).getByLabel('Hacia').selectOption('Efectivo');
  await dialog(page).getByLabel('Nota (opcional)').fill('Retiro de cajero');
  await expectSound(page);
  const request = sent(page, 'POST', '/transactions');
  await dialog(page).getByRole('button', { name: 'Guardar' }).click();
  expect((await request).postDataJSON()).toMatchObject({
    ...{ type: 'TRANSFER', amount: 100, accountId: 'a-2', toAccountId: 'a-1' },
    note: 'Retiro de cajero',
  });
});

test('los movimientos de una cuenta, con lo que entró y salió de ella', async ({ page }) => {
  await signedIn(page, MOVED);
  await page.goto('/accounts');
  await page.getByRole('link', { name: 'Movimientos de Efectivo, Efectivo' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Efectivo' })).toBeVisible();
  await expect(page.getByText('Saldo de hoy')).toContainText('S/ 280.00');
  const movements = page.getByRole('region', { name: 'Movimientos' });
  const rows = movements.getByRole('listitem');
  await expect(rows).toHaveCount(2);
  // A Efectivo le entró
  await expect(rows.first()).toContainText('+100.00');
  await expect(rows.last()).toContainText('−30.00');
  await expect(movements.getByRole('heading', { level: 3 })).toHaveText([
    'Diciembre 2026',
    'Noviembre 2026',
  ]);
  await expect(movements).toContainText('Saldo inicial y correcciones S/ 200.00');
  await expectSound(page);

  // De Interbank salió
  await page.goto('/accounts/a-2');
  await expect(rows.first()).toContainText('−100.00');
  await expect(rows.last()).toContainText('−200.00');
  // Y a Dólares llegó en dólares
  await page.goto('/accounts/a-3');
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText('+$ 50.00');
  await page.getByRole('button', { name: 'Mover dinero' }).click();
  await expect(dialog(page).getByLabel('Desde')).toHaveValue('a-3');
});

test('la página de una tarjeta, de una archivada y de una que no existe', async ({ page }) => {
  await signedIn(page, MOVED);
  await page.goto('/accounts/c-1');
  await expect(page.getByText('Deuda en soles').locator('..')).toContainText('S/ 850.00');
  await expect(page.getByText('Deuda en dólares').locator('..')).toContainText('$ 0.00');
  await expect(page.getByText('Deuda total').locator('..')).toContainText('S/ 850.00');
  await expect(page.getByText('Deuda inicial')).toContainText('S/ 850.00');
  await expect(page.getByText('Todavía no entró ni salió nada.')).toBeVisible();
  await page.getByRole('button', { name: 'Pagar tarjeta' }).click();
  await expect(dialog(page).getByLabel('Monto')).toHaveValue('850.00');
  await page.goto('/accounts/x-1');
  await expect(page.getByText('Archivada')).toBeVisible();
  await expect(page.getByRole('button', { name: /Mover|Movimiento/ })).toHaveCount(0);
  await page.goto('/accounts/otra');
  await expect(page.getByText('Esa cuenta no existe')).toBeVisible();
});

test('una tarjeta sin deuda no se puede pagar', async ({ page }) => {
  let card = { accountId: 'c-1', balance: 0, balanceBase: 0, debt: 0 };
  await signedIn(page, { ...MOVED, 'GET /accounts/balances': (route) => ok([card])(route) });
  const pay = page.getByRole('button', { name: /^Pagar / });
  for (const path of ['/accounts', '/accounts/c-1']) {
    // Ya pagada, y con saldo a favor
    for (const balance of [0, 25]) {
      card = { ...card, balance, balanceBase: balance, debt: 0 };
      await page.goto(path);
      await expect(pay).toBeDisabled();
      await expect(pay).toHaveAttribute('title', 'No debes nada en esta tarjeta.');
    }
    await expectSound(page);
    card = { ...card, balance: -0.5, balanceBase: -0.5, debt: 0.5 };
    await page.goto(path);
    await expect(pay).toBeEnabled();
  }
});

test('una cuenta con muchos movimientos los trae por partes', async ({ page }) => {
  let changed = false;
  const asked: string[] = [];
  await signedIn(page, {
    ...DATA,
    'GET /transactions': (route) => {
      const query = new URL(route.request().url()).searchParams;
      if (query.get('status') === 'PLANNED') {
        return ok({ items: [{ ...MARKET, id: 'p', note: 'Luz', status: 'PLANNED' }] })(route);
      }
      asked.push([query.get('status'), query.get('cursor')].join(' '));

      return ok(
        query.get('cursor')
          ? { items: [MARKET] }
          : { items: [{ ...CASH_OUT, note: changed ? 'Cajero' : 'Retiro' }], nextCursor: 'sigue' },
      )(route);
    },
    'DELETE /transactions/t-1': ok(),
    'DELETE /transactions/t-2': (route) => {
      changed = true;
      return ok()(route);
    },
  });
  await page.goto('/accounts/a-1');
  const movements = page.getByRole('region', { name: 'Movimientos' });
  await expect(page.getByRole('region', { name: 'Pendientes' })).toContainText('Luz');
  await expect(movements).not.toContainText('Luz');
  await expect(movements.getByRole('listitem')).toHaveCount(1);
  await expect(page.getByText('Saldo inicial')).toHaveCount(0);
  await page.getByRole('button', { name: 'Ver más antiguos' }).click();
  await expect(movements.getByRole('listitem')).toHaveCount(2);
  await expect(page.getByText('Saldo inicial')).toBeVisible();
  // Tras un cambio se siguen viendo los que ya se habían pedido
  await page.getByRole('button', { name: /^Editar Mercado/ }).click();
  await dialog(page).getByRole('button', { name: 'Eliminar' }).click();
  const confirm = page.getByRole('dialog', { name: '¿Eliminar este movimiento?' });
  await confirm.getByRole('button', { name: 'Eliminar' }).click();
  await expect(movements).toContainText('Cajero');
  await expect(movements.getByRole('listitem')).toHaveCount(2);
  // Solo lo ya hecho: lo pendiente aún no cambia el saldo
  expect(asked).toEqual(['POSTED ', 'POSTED sigue', 'POSTED ', 'POSTED sigue']);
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
  await expect(page.getByRole('button', { name: /Nueva cuenta|Editar|Mover/ })).toHaveCount(0);
  await expect(page.getByRole('link', { name: /^Movimientos de Interbank/ })).toBeVisible();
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
  await page.getByLabel('Deuda actual', { exact: true }).fill('1,250.40');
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
  await expect(page.getByLabel('Deuda actual', { exact: true })).toHaveValue('850.00');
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

test('editar enseña el saldo de hoy, y al corregirlo queda en lo que se escribe', async ({
  page,
}) => {
  // Empezó con 5000 y salieron 1000
  let openingBalance = 5000;
  let balance = 4000;
  await signedIn(page, {
    'GET /accounts': (route) => ok([{ ...ACCOUNTS[1], openingBalance }])(route),
    'GET /accounts/balances': (route) =>
      ok([{ accountId: 'a-2', balance, balanceBase: balance }])(route),
    'PUT /accounts/a-2': ok({}),
  });
  await page.goto('/accounts');
  await page.getByRole('button', { name: 'Editar Interbank' }).click();
  const field = page.getByLabel('Saldo actual');
  await expect(field).toHaveValue('4,000.00');
  await expect(page.getByText(/pasará de/)).toHaveCount(0);
  await field.fill('500');
  await expect(page.getByText(/pasará de S.*4,000.00 a S.*500.00/)).toBeVisible();
  await expectSound(page);
  // Vacío no deja la cuenta en cero
  await field.fill('');
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByText('Escribe cuánto hay hoy.')).toBeVisible();

  // Mientras tanto, en otro aparato, salieron 100 y se corrigió: igual tiene que quedar en 500
  openingBalance = 5200;
  balance = 4100;
  await field.fill('500');
  const request = sent(page, 'PUT', '/accounts/a-2');
  await page.getByRole('button', { name: 'Guardar' }).click();
  expect((await request).postDataJSON()).toMatchObject({ openingBalance: 1600 });
});

test('una cuenta en negativo se puede corregir, o pasar a tarjeta sin perder lo que tenía', async ({
  page,
}) => {
  await signedIn(page, {
    'GET /accounts': ok([{ ...ACCOUNTS[1], openingBalance: 100 }]),
    'GET /accounts/balances': ok([{ accountId: 'a-2', balance: -900, balanceBase: -900 }]),
    'PUT /accounts/a-2': ok({}),
  });
  await page.goto('/accounts');
  for (const [change, openingBalance] of [
    [() => page.getByLabel('Saldo actual').fill('100'), 1100],
    [() => page.getByLabel('Tipo', { exact: true }).selectOption('CREDIT_CARD'), 100],
  ] as const) {
    await page.getByRole('button', { name: 'Editar Interbank' }).click();
    await expect(page.getByLabel('Saldo actual')).toHaveValue('−900.00');
    await change();
    const request = sent(page, 'PUT', '/accounts/a-2');
    await page.getByRole('button', { name: 'Guardar' }).click();
    expect((await request).postDataJSON()).toMatchObject({ openingBalance });
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }
});

test('corregir la deuda de una tarjeta se escribe en positivo', async ({ page }) => {
  const card = { ...ACCOUNTS[3], openingBalance: -200 };
  await signedIn(page, { ...DATA, 'GET /accounts': ok([card]), 'PUT /accounts/c-1': ok({}) });
  await page.goto('/accounts');
  await page.getByRole('button', { name: 'Editar Visa BCP' }).click();
  await page.getByLabel('Deuda actual', { exact: true }).fill('900');
  await expect(page.getByText(/La deuda pasará de S.*850.00 a S.*900.00/)).toBeVisible();
  const request = sent(page, 'PUT', '/accounts/c-1');
  await page.getByRole('button', { name: 'Guardar' }).click();
  // Debía 650 por sus compras; faltan 50 más
  expect((await request).postDataJSON()).toMatchObject({ openingBalance: -250 });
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

test.describe('una tarjeta en soles y dólares', () => {
  const VISA = ACCOUNTS[3];
  const USD_CARD = {
    ...{ ...BASE, id: 'c-2', name: 'Visa BCP', type: 'CREDIT_CARD', currency: 'USD' },
    mainCardId: 'c-1',
  };
  const MONTHS = [
    {
      ...{ period: '2027-01', closingDate: '2027-01-20', dueDate: '2027-02-15' },
      ...{ spent: 60, extraSpent: 5, paid: 0, extraPaid: 0 },
    },
    {
      ...{ period: '2026-12', closingDate: '2026-12-20', dueDate: '2027-01-15' },
      ...{ spent: 850, extraSpent: 40, paid: 0, extraPaid: 0 },
    },
  ];
  const REAL = { ...MONTHS[1], statementAmount: 850, extraAmount: 40, totalAmount: 1010 };
  const TWO = {
    ...MOVED,
    'GET /accounts': ok([...ACCOUNTS, USD_CARD]),
    'GET /accounts/balances': ok([
      ...BALANCES,
      { accountId: 'c-2', balance: -40, balanceBase: -150, debt: 40, currency: 'USD' },
    ]),
    'GET /accounts/c-1/card-months': ok(MONTHS),
    'GET /categories': ok([
      { id: 'fees', name: 'Intereses y comisiones', kind: 'EXPENSE', archived: false },
    ]),
    'GET /installment-plans': ok([]),
    'GET /exchange-rates': ok([
      { id: 'r', fromCurrency: 'USD', toCurrency: 'PEN', date: '2026-12-01', rate: 3.75 },
    ]),
  };
  const cards = (page: Page) => page.getByRole('region', { name: 'Tarjetas de crédito' });

  test.beforeEach(({ page }) => page.clock.setFixedTime(new Date('2026-12-24T15:00:00Z')));

  test('enseña las dos deudas y un total aproximado; con el del banco, el real', async ({
    page,
  }) => {
    await signedIn(page, TWO);
    await page.goto('/accounts');
    await expect(cards(page).getByRole('button', { name: /^Pagar/ })).toHaveCount(1);
    await expect(cards(page)).toContainText(/Deuda en soles\s*S\/\s850.00/);
    await expect(cards(page)).toContainText(/Deuda en dólares\s*\$\s40.00/);
    await expect(cards(page)).toContainText(/Deuda total aproximada\s*S\/\s1,000.00/);
    // 850 + 150 de 3,000
    await expect(cards(page).getByRole('img', { name: 'Usaste el 33 % del límite' })).toBeVisible();
    await expectSound(page);
    await page.route('**/accounts/c-1/card-months', ok([MONTHS[0], REAL]));
    await page.reload();
    await expect(cards(page)).toContainText(/Total según el banco\s*S\/\s1,010.00/);
  });

  test('se paga entera: propone lo que cobra el banco y anota los intereses', async ({ page }) => {
    await signedIn(page, {
      ...TWO,
      'GET /accounts/c-1/card-months': ok([MONTHS[0], REAL]),
      'POST /accounts/c-1/card-payments': ok({ payment: CASH_OUT, extraPayment: CASH_OUT }, 201),
    });
    await page.goto('/accounts');
    await cards(page).getByRole('button', { name: 'Pagar Visa BCP' }).click();
    const box = dialog(page);
    await expect(box.getByLabel('Pagas de la deuda en soles')).toHaveValue('860.00');
    await expect(box.getByLabel('Pagas de la deuda en dólares')).toHaveValue('40.00');
    await expect(box.getByLabel('Lo que te cuesta, en soles')).toHaveValue('150.00');
    await expect(box).toContainText('S/ 1,010.00');
    await expect(box).toContainText('Es lo que cobra el banco por diciembre 2026.');
    await expect(box.getByRole('checkbox', { name: /Los S\/.10.00 de más/ })).toBeChecked();
    await expectSound(page);
    await box.getByLabel('¿De qué cuenta sale?').selectOption('Efectivo');
    await box.getByRole('button', { name: 'Pagar', exact: true }).click();
    await expect(box).toContainText('no alcanza');
    await box.getByLabel('¿De qué cuenta sale?').selectOption('Interbank');
    const request = sent(page, 'POST', '/accounts/c-1/card-payments');
    await box.getByRole('button', { name: 'Pagar', exact: true }).click();
    expect((await request).postDataJSON()).toEqual({
      ...{ fromAccountId: 'a-2', date: '2026-12-24', amount: 860, extraAmount: 40, extraCost: 150 },
      ...{ interest: 10, interestCategoryId: 'fees', interestNote: 'Intereses y comisiones' },
    });
    expect((await request).headers()['idempotency-key']).toBeTruthy();
    await expect(page.getByText('Pago guardado.')).toBeVisible();
  });

  test('se puede pagar solo la deuda en dólares', async ({ page }) => {
    await signedIn(page, { ...TWO, 'POST /transactions': ok(CASH_OUT, 201) });
    await page.goto('/accounts');
    await cards(page).getByRole('button', { name: 'Pagar Visa BCP' }).click();
    await dialog(page).getByLabel('Pagas de la deuda en soles').fill('');
    await dialog(page).getByLabel('Lo que te cuesta, en soles').fill('');
    await dialog(page).getByRole('button', { name: 'Pagar', exact: true }).click();
    await expect(dialog(page)).toContainText('Escribe cuánto te cuesta.');
    await dialog(page).getByLabel('Lo que te cuesta, en soles').fill('148');
    const request = sent(page, 'POST', '/transactions');
    await dialog(page).getByRole('button', { name: 'Pagar', exact: true }).click();
    expect((await request).postDataJSON()).toEqual({
      ...{ type: 'TRANSFER', date: '2026-12-24', amount: 148, accountId: 'a-2' },
      ...{ toAccountId: 'c-2', toAmount: 40 },
    });
  });

  test('su página junta las dos y enseña lo gastado y lo pagado cada mes', async ({ page }) => {
    await signedIn(page, {
      ...TWO,
      'GET /accounts/c-1/card-months': ok([MONTHS[0], { ...REAL, paid: 1010 }]),
    });
    await page.goto('/accounts/c-2');
    await expect(page).toHaveURL(/\/accounts\/c-1$/);
    await expect(page.getByText('Deuda en dólares').locator('..')).toContainText('40.00');
    const history = page.getByRole('region', { name: 'Mes a mes' });
    const december = history.getByRole('listitem').filter({ hasText: 'Diciembre 2026' });
    await expect(december).toContainText('Cortó el 20 dic');
    await expect(december).toContainText(/Gastado en soles\s*S\/\s850.00/);
    await expect(december).toContainText(/Gastado en dólares\s*\$\s40.00/);
    await expect(december).toContainText(/Pagado\s*S\/\s1,010.00/);
    await expect(history.getByRole('listitem').first()).toContainText('aún abierto');
    await expectSound(page);
  });

  test('al editar la tarjeta se escribe lo que ya se debe en dólares', async ({ page }) => {
    await signedIn(page, {
      ...DATA,
      'PUT /accounts/c-1': ok(VISA),
      'PUT /accounts/c-1/extra-currency': ok(USD_CARD),
    });
    await page.goto('/accounts');
    await page.getByRole('button', { name: 'Editar Visa BCP' }).click();
    await dialog(page)
      .getByLabel(/^Deuda actual en dólares/)
      .fill('25');
    await expectSound(page);
    const request = sent(page, 'PUT', '/accounts/c-1/extra-currency');
    await dialog(page).getByRole('button', { name: 'Guardar' }).click();
    expect((await request).postDataJSON()).toEqual({ currency: 'USD', openingBalance: -25 });
    await expect(page.getByText('Cambios guardados.')).toBeVisible();
  });

  test('una compra en dólares con una tarjeta que aún no los usó', async ({ page }) => {
    await signedIn(page, {
      ...TWO,
      'GET /accounts': ok(ACCOUNTS),
      'GET /accounts/balances': ok(BALANCES),
      'GET /transactions': ok({ items: [] }),
      'PUT /accounts/c-1/extra-currency': ok(USD_CARD),
      'POST /transactions': ok(CASH_OUT, 201),
    });
    await page.goto('/accounts');
    // Las tres cifras salen siempre
    await expect(cards(page)).toContainText(/Deuda en soles\s*S\/\s850.00/);
    await expect(cards(page)).toContainText(/Deuda en dólares\s*\$\s0.00/);
    await expect(cards(page)).toContainText(/Deuda total\s*S\/\s850.00/);
    await page.getByRole('button', { name: 'Compra con Visa BCP' }).click();
    const box = dialog(page);
    await expect(box.getByRole('radio', { name: 'Soles (PEN)' })).toBeChecked();
    await expect(box.getByLabel(/^Tipo de cambio/)).toHaveCount(0);
    await box.getByRole('radio', { name: 'Dólares (USD)' }).check();
    await expect(box.getByLabel('Cuenta', { exact: true }).locator('option:checked')).toHaveText(
      'Visa BCP',
    );
    await expect(box.getByLabel(/^Tipo de cambio/)).toHaveValue('3.75');
    await box.getByLabel(/^Monto/).fill('10');
    await box.getByLabel('Categoría', { exact: true }).selectOption({ index: 1 });
    await expectSound(page);
    const joined = sent(page, 'PUT', '/accounts/c-1/extra-currency');
    const request = sent(page, 'POST', '/transactions');
    await box.getByRole('button', { name: 'Guardar' }).click();
    expect((await joined).postDataJSON()).toEqual({ currency: 'USD' });
    expect((await request).postDataJSON()).toMatchObject({
      ...{ type: 'EXPENSE', amount: 10, accountId: 'c-2', exchangeRate: 3.75 },
    });
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('una compra guardada en soles se pasa a dólares', async ({ page }) => {
    const bought = {
      ...{ id: 't-1', type: 'EXPENSE', status: 'POSTED', date: '2026-12-20', amount: 100 },
      ...{ currency: 'PEN', accountId: 'c-1', categoryId: 'fees', version: 1 },
    };
    await signedIn(page, {
      ...TWO,
      'GET /transactions': ok({ items: [bought] }),
      'PUT /transactions/t-1': ok({ ...bought, accountId: 'c-2', currency: 'USD' }),
    });
    await page.goto('/accounts/c-1');
    await page
      .getByRole('button', { name: /^Editar Intereses/ })
      .first()
      .click();
    const box = dialog(page);
    await box.getByRole('radio', { name: 'Dólares (USD)' }).check();
    // Se puede cambiar de idea
    await box.getByRole('radio', { name: 'Soles (PEN)' }).check();
    await expect(box.getByLabel(/^Tipo de cambio/)).toHaveCount(0);
    await box.getByRole('radio', { name: 'Dólares (USD)' }).check();
    const request = sent(page, 'PUT', '/transactions/t-1');
    await box.getByRole('button', { name: 'Guardar cambios' }).click();
    expect((await request).postDataJSON()).toMatchObject({
      ...{ accountId: 'c-2', amount: 100, exchangeRate: 3.75, version: 1 },
    });
  });

  test('el estado de cuenta guarda los dólares y el total que cobra el banco', async ({ page }) => {
    await signedIn(page, {
      ...TWO,
      'GET /accounts/c-1/statements': ok([]),
      'PUT /accounts/c-1/statements/2026-12': ok(REAL),
    });
    await page.goto('/accounts');
    await page.getByRole('button', { name: 'Estado de cuenta de Visa BCP' }).click();
    await dialog(page).getByLabel('Monto en soles (opcional)').fill('850');
    await dialog(page).getByLabel('Monto en dólares (opcional)').fill('40');
    await dialog(page)
      .getByLabel(/^Total que cobra el banco/)
      .fill('1010');
    await expectSound(page);
    const request = sent(page, 'PUT', '/accounts/c-1/statements/2026-12');
    await dialog(page).getByRole('button', { name: 'Guardar' }).click();
    expect((await request).postDataJSON()).toEqual({
      ...{ closingDate: '2026-12-20', dueDate: '2027-01-15' },
      ...{ statementAmount: 850, extraAmount: 40, totalAmount: 1010 },
    });
  });
});
