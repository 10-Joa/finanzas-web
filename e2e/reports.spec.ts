import { Page, expect, test } from '@playwright/test';
import { Answer, WORKSPACE, expectSound, ok, problem, signedIn } from './support';

const ACCOUNT = { type: 'SAVINGS', currency: 'PEN', openingBalance: 0, archived: false };
const MOVE = {
  id: 't-1',
  type: 'EXPENSE',
  amount: 12,
  currency: 'PEN',
  accountId: 'cash',
  categoryId: 'food',
  date: '2026-12-24',
  note: 'Mercado',
  status: 'POSTED',
  createdAt: '2026-12-24T10:00:00Z',
  createdBy: 'p-1',
  version: 0,
};
const WATER = { ...MOVE, id: 'n-1', note: 'Agua', status: 'PLANNED', date: '2026-12-26' };
const balance = (accountId: string, amount: number, more = {}) => ({
  accountId,
  name: accountId,
  type: 'SAVINGS',
  currency: 'PEN',
  balance: amount,
  balanceBase: amount,
  ...more,
});
const query = (route: Parameters<Answer>[0]) => new URL(route.request().url()).searchParams;

const DATA: Record<string, Answer> = {
  'GET /accounts': ok([
    { ...ACCOUNT, id: 'cash', name: 'Mi efectivo', type: 'CASH' },
    { ...ACCOUNT, id: 'usd', name: 'Ahorros', currency: 'USD' },
    { ...ACCOUNT, id: 'visa', name: 'Visa', type: 'CREDIT_CARD' },
  ]),
  'GET /accounts/balances': ok([
    balance('cash', 1300),
    balance('usd', 10, { currency: 'USD', balanceBase: undefined }),
    balance('visa', -50, { type: 'CREDIT_CARD', debt: 50 }),
  ]),
  'GET /categories': ok([{ id: 'food', name: 'Comida', kind: 'EXPENSE', archived: false }]),
  'GET /projects': ok([{ id: 'p-1', name: 'Casa', status: 'ACTIVE' }]),
  'GET /transactions': (route) =>
    ok({ items: query(route).get('status') === 'PLANNED' ? [WATER] : [MOVE] })(route),
  'GET /reports/monthly': (route) => {
    const month = query(route).get('from')?.slice(0, 7);
    const totals =
      month === '2026-12'
        ? { income: 4200, expense: 3490, net: 710, savingsRate: 0.169 }
        : { income: 0, expense: 80, net: -80 };
    return ok({ averageIncome: 0, averageExpense: 0, months: [{ month, ...totals }] })(route);
  },
  'GET /reports/by-category': ok({
    rows: [
      { name: 'Comida', amount: 1500, categoryId: 'food' },
      { name: 'Diezmo', amount: 750 },
      ...[500, 270, 150, 50, 30.1, 20.2].map((amount, i) => ({ name: `Otra ${i}`, amount })),
    ],
  }),
  'GET /reports/weekly': (route) => {
    const january = query(route).get('month') === '2027-01';
    // Todos los días de las semanas del mes, como el servidor
    const first = Date.UTC(2026, 11, january ? 28 : 0);
    const days = Array.from({ length: 35 }, (_, i) => {
      const date = new Date(first + i * 86_400_000).toISOString().slice(0, 10);
      return { date, transactions: WEEK.filter((move) => move.date === date) };
    });
    const weeks = [0, 7, 14, 21, 28].map((i) => ({
      weekStart: days[i].date,
      ...(days[i].date === '2026-12-21'
        ? { income: 380, expense: 429.7, net: -49.7 }
        : { income: 0, expense: 0, net: 0 }),
    }));
    return ok({ days, weeks })(route);
  },
};
const WEEK = [
  { ...MOVE, id: 'w-1', date: '2026-12-21', type: 'INCOME', amount: 380, note: 'Pago chamba' },
  { ...MOVE, id: 'w-2', date: '2026-12-22', accountId: 'visa', note: 'Zapatos', projectId: 'p-1' },
  {
    ...MOVE,
    id: 'w-3',
    date: '2026-12-23',
    type: 'TRANSFER',
    toAccountId: 'visa',
    note: undefined,
    categoryId: undefined,
  },
  MOVE,
  WATER,
];
const figure = (page: Page, label: string) =>
  page.getByText(label, { exact: true }).locator('..').getByRole('definition');
const region = (page: Page, name: string) => page.getByRole('region', { name });

test.beforeEach(({ page }) => page.clock.setFixedTime(new Date('2026-12-24T15:00:00Z')));

test.describe('Resumen', () => {
  test('muestra el mes: totales, categorías y saldos', async ({ page }) => {
    await signedIn(page, DATA);
    await page.goto('/summary');
    await expect(page.getByRole('heading', { level: 1, name: 'Diciembre 2026' })).toBeVisible();
    await expect(figure(page, 'Ingresos')).toHaveText('S/ 4,200.00');
    await expect(figure(page, 'Egresos')).toHaveText('S/ 3,490.00');
    await expect(figure(page, 'Balance del mes')).toHaveText([
      'S/ 710.00',
      'Es el 16.9 % de lo que ingresó.',
    ]);
    await expect(figure(page, 'Te queda en total')).toHaveText([
      '27.1 %',
      'Gastaste S/ 3,490.00 de S/ 4,790.00 (72.9 %)',
      'S/ 1,300.00',
      'Hoy. Falta sumar cuentas en otra moneda.',
    ]);
    await expect(page.getByText('Las compras con tarjeta no están')).toBeVisible();
    const categories = region(page, 'Gastos por categoría');
    await expect(categories.getByRole('listitem')).toHaveCount(6);
    await expect(categories.getByRole('listitem').first()).toContainText('Comida');
    await expect(categories).toContainText('Y 2 más, por S/ 50.30.');
    const balances = region(page, 'Saldo por cuenta');
    await expect(balances).toContainText('Mi efectivo');
    await expect(balances.getByRole('listitem').last()).toContainText('S/ 1,300.00');
    await expect(balances).toContainText('El total no incluye «Ahorros»');
    await expect(balances).not.toContainText('Visa');
    await expectSound(page);
  });

  test('las compras con tarjeta no salen entre los últimos movimientos', async ({ page }) => {
    const card = (i: number) => ({ ...MOVE, id: `c-${i}`, accountId: 'visa', note: `Compra ${i}` });
    const items = [...Array.from({ length: 12 }, (_, i) => card(i)), MOVE];
    await signedIn(page, {
      ...DATA,
      'GET /transactions': (route) =>
        ok({
          items:
            query(route).get('status') === 'PLANNED'
              ? []
              : items.slice(0, Number(query(route).get('limit'))),
        })(route),
    });
    await page.goto('/summary');
    // Aunque las compras sean más recientes, lo demás no se queda fuera
    await expect(region(page, 'Últimos movimientos').getByRole('listitem')).toHaveCount(1);
    await expect(page.getByText('Compra 1')).toHaveCount(0);
  });

  test('lo que queda en total suma las cuentas, sin las tarjetas', async ({ page }) => {
    const money = [balance('cash', 1300), balance('usd', 10, { currency: 'USD', balanceBase: 37 })];
    const visa = balance('visa', -50, { type: 'CREDIT_CARD', debt: 50 });
    let balances = [...money, visa];
    await signedIn(page, { ...DATA, 'GET /accounts/balances': (route) => ok(balances)(route) });
    await page.goto('/summary');
    const left = figure(page, 'Te queda en total');
    await expect(left).toHaveText([
      '27.7 %',
      'Gastaste S/ 3,490.00 de S/ 4,827.00 (72.3 %)',
      'S/ 1,337.00',
      'Hoy, sumando todas tus cuentas, sin las tarjetas.',
    ]);
    balances = money;
    await page.reload();
    await expect(left.last()).toHaveText('Hoy, sumando todas tus cuentas.');
    // En otro mes, el dinero de hoy no se compara con lo que se gastó entonces
    await page.goto('/summary?month=2026-11');
    await expect(left).toHaveText(['S/ 1,337.00', 'Hoy, sumando todas tus cuentas.']);
    await page.goto('/summary');
    // Sin cuentas no hay nada que sumar
    balances = [];
    await page.reload();
    await expect(figure(page, 'Ingresos')).toBeVisible();
    await expect(left).toHaveCount(0);
  });

  test('otro mes tiene su dirección, y el foco se queda en la flecha', async ({ page }) => {
    const planned: (string | null)[] = [];
    await signedIn(page, {
      ...DATA,
      'GET /transactions': (route) => {
        if (query(route).get('status') === 'PLANNED') planned.push(query(route).get('from'));
        return ok({ items: [] })(route);
      },
    });
    await page.goto('/summary');
    const previous = page.getByRole('link', { name: 'Mes anterior' });
    await previous.focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL('/summary?month=2026-11');
    await expect(page.getByRole('heading', { level: 1, name: 'Noviembre 2026' })).toBeVisible();
    await expect(previous).toBeFocused();
    await expect(figure(page, 'Balance del mes')).toHaveText([
      '−S/ 80.00',
      'Gastaste más de lo que ingresó.',
    ]);
    await expect(page.getByText('Sin movimientos en noviembre 2026')).toBeVisible();
    await expect(page.getByText('Lo que hay hoy, no al final de ese mes.')).toBeVisible();
    // En el mes en curso salen todos los pendientes; en otro, los suyos
    expect(planned).toEqual([null, '2026-11-01']);
    await page.getByRole('link', { name: 'Hoy' }).click();
    await expect(page).toHaveURL('/summary');
    await page.goBack();
    await expect(page.getByRole('heading', { level: 1, name: 'Noviembre 2026' })).toBeVisible();
    await page.goto('/summary?month=2026-99');
    await expect(page.getByRole('heading', { level: 1, name: 'Diciembre 2026' })).toBeVisible();
  });

  test('marcar un pendiente como pagado, con su día y si alcanza', async ({ page }) => {
    let paid = false;
    const sent: unknown[] = [];
    await signedIn(page, {
      ...DATA,
      'GET /accounts/balances': ok([balance('cash', 11), balance('usd', 10, { currency: 'USD' })]),
      'GET /transactions': (route) =>
        ok({ items: query(route).get('status') === 'PLANNED' && !paid ? [WATER] : [] })(route),
      'PUT /transactions/n-1': (route) => {
        paid = true;
        sent.push(route.request().postDataJSON());
        return ok({ ...WATER, status: 'POSTED' })(route);
      },
    });
    await page.goto('/summary');
    await page.getByRole('button', { name: /Agua.*Toca para confirmar/ }).click();
    const dialog = page.getByRole('dialog', { name: 'Marcar como pagado' });
    const save = dialog.getByRole('button', { name: 'Marcar como pagado' });
    // Vence el 26 y hoy es 24: no se puede pagar en el futuro
    await expect(dialog.getByLabel('Día en que lo pagaste')).toHaveValue('2026-12-24');
    await save.click();
    await expect(dialog.getByText('En «Mi efectivo» tienes S/ 11.00: no alcanza.')).toBeVisible();
    await expectSound(page);
    expect(sent).toEqual([]);

    await dialog.getByLabel(/^Monto/).fill('10.50');
    await dialog.getByLabel('Día en que lo pagaste').fill('2026-12-25');
    await save.click();
    await expect(dialog.getByText('Ese día aún no llega.')).toBeVisible();
    await dialog.getByLabel('Día en que lo pagaste').fill('2026-12-22');
    await save.click();
    await expect(page.getByText('Marcado como pagado.')).toBeVisible();
    await expect(region(page, 'Pendientes')).toHaveCount(0);
    expect(sent).toEqual([
      {
        ...{ type: 'EXPENSE', note: 'Agua', categoryId: 'food', accountId: 'cash' },
        ...{ amount: 10.5, date: '2026-12-22', status: 'POSTED', version: 0 },
      },
    ]);
  });

  test('si falla lo de las metas o lo pendiente, los saldos y las cifras se ven igual', async ({
    page,
  }) => {
    let down = true;
    const failing =
      (answer: Answer): Answer =>
      (route) =>
        down ? problem(500, 'INTERNAL_ERROR', 'Falló')(route) : answer(route);
    await signedIn(page, {
      ...DATA,
      'GET /savings/goals': failing(ok([])),
      'GET /recurring-rules': failing(ok([])),
      'GET /reports/by-category': failing(DATA['GET /reports/by-category']),
    });
    await page.goto('/summary');
    await expect(region(page, 'Saldo por cuenta')).toContainText('1,300.00');
    await expect(region(page, 'Últimos movimientos')).toContainText('Mercado');
    await expect(page.getByText('Algo falló en el servidor')).toHaveCount(3);
    await expectSound(page);
    down = false;
    await page.getByRole('button', { name: 'Reintentar' }).first().click();
    await expect(region(page, 'Pendientes')).toContainText('Agua');
  });

  test('con más pendientes de los que caben en una página salen todos, primero el más atrasado', async ({
    page,
  }) => {
    const old = { ...WATER, id: 'n-0', note: 'Luz de hace meses', date: '2026-08-02' };
    await signedIn(page, {
      ...DATA,
      'GET /transactions': (route) =>
        query(route).get('status') !== 'PLANNED'
          ? ok({ items: [] })(route)
          : query(route).get('cursor') === 'sigue'
            ? ok({ items: [old] })(route)
            : ok({ items: [WATER], nextCursor: 'sigue' })(route),
    });
    await page.goto('/summary');
    const rows = region(page, 'Pendientes').getByRole('listitem');
    await expect(rows).toHaveCount(2);
    await expect(rows.first()).toContainText('Luz de hace meses');
  });

  test('si pasa la medianoche con la app abierta, cambia de mes sola', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2027-01-01T04:59:00Z'));
    await signedIn(page, DATA);
    await page.goto('/summary');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Diciembre 2026');
    await page.clock.setFixedTime(new Date('2027-01-01T05:01:00Z'));
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Enero 2027');
  });

  test('una transferencia pendiente conserva su destino y también comprueba el saldo', async ({
    page,
  }) => {
    let cash = 11;
    const sent: unknown[] = [];
    const move = { ...WATER, type: 'TRANSFER', toAccountId: 'usd', toAmount: 3, exchangeRate: 4 };
    await signedIn(page, {
      ...DATA,
      'GET /accounts/balances': (route) => ok([balance('cash', cash)])(route),
      'GET /transactions': ok({ items: [move] }),
      'PUT /transactions/n-1': (route) => {
        sent.push(route.request().postDataJSON());
        return ok(move)(route);
      },
    });
    await page.goto('/summary');
    const open = region(page, 'Pendientes').getByRole('button', { name: /Toca para confirmar/ });
    const save = page.getByRole('dialog').getByRole('button', { name: 'Marcar como hecho' });
    await open.click();
    await save.click();
    await expect(page.getByText('no alcanza')).toBeVisible();
    expect(sent).toEqual([]);
    await page.getByRole('button', { name: 'Cancelar' }).click();
    cash = 12;
    await open.click();
    await save.click();
    await expect(page.getByText('Marcado como hecho.')).toBeVisible();
    expect(sent[0]).toMatchObject({ toAccountId: 'usd', toAmount: 3, exchangeRate: 4, amount: 12 });
  });

  test('si se cortó la red pero ya se había marcado, al repetirlo no culpa a nadie', async ({
    page,
  }) => {
    let tries = 0;
    let amount = 0;
    await signedIn(page, {
      ...DATA,
      'GET /transactions/n-1': (route) =>
        ok({ ...WATER, status: 'POSTED', date: '2026-12-24', amount, version: 1 })(route),
      'PUT /transactions/n-1': (route) => {
        amount = (route.request().postDataJSON() as { amount: number }).amount;
        return ++tries % 2 === 1
          ? route.abort()
          : problem(409, 'TRANSACTION_CHANGED', 'El movimiento cambió.')(route);
      },
    });
    await page.goto('/summary');
    await page.getByRole('button', { name: /Toca para confirmar/ }).click();
    const save = page.getByRole('dialog').getByRole('button', { name: 'Marcar como pagado' });
    await save.click();
    await expect(page.getByText('No se pudo conectar con el servidor.')).toBeVisible();
    await save.click();
    await expect(page.getByText('Marcado como pagado.')).toBeVisible();
  });

  test('si no se puede marcar, dice por qué', async ({ page }) => {
    await signedIn(page, {
      ...DATA,
      'PUT /transactions/n-1': problem(409, 'TRANSACTION_IN_USE', 'No se puede cambiar'),
    });
    await page.goto('/summary');
    await page.getByRole('button', { name: /Toca para confirmar/ }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Marcar como pagado' }).click();
    await expect(dialog.getByRole('alert')).toContainText('No se puede cambiar');
    // Y desde ahí se llega al formulario completo, para lo demás o para eliminarlo
    await dialog.getByRole('button', { name: 'Editar o eliminar' }).click();
    await expect(page.getByLabel('Pendiente (aún no pagado)')).toBeChecked();
    await expect(page.getByRole('dialog')).toHaveCount(1);
  });

  test('quien solo consulta no puede marcar nada', async ({ page }) => {
    await signedIn(page, { ...DATA, 'GET /workspaces': ok([{ ...WORKSPACE, role: 'VIEWER' }]) });
    await page.goto('/summary');
    await expect(region(page, 'Pendientes')).toContainText('Agua');
    await expect(page.getByRole('button', { name: /Toca|Editar/ })).toHaveCount(0);
  });
});

test.describe('Semana', () => {
  test('muestra cada día y explica lo que no suma', async ({ page }, { project }) => {
    await signedIn(page, DATA);
    await page.goto('/week');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Semana 21 – 27 dic');
    await expect(page.getByRole('heading', { level: 2 })).toHaveText([
      'Lun 21',
      'Mar 22',
      'Mié 23',
      /Jue 24\s+Hoy/,
      'Vie 25',
      'Sáb 26',
      'Dom 27',
      'Compras con tarjeta de esta semana',
    ]);
    await expect(figure(page, 'Neto de la semana')).toHaveText('−S/ 49.70');
    await expect(figure(page, 'Gasto diario promedio')).toHaveText('S/ 61.39');
    await expect(region(page, 'Lun 21')).toContainText('+380.00');
    // La compra con tarjeta no es un egreso todavía: se ve en la tarjeta
    await expect(region(page, 'Mar 22')).toHaveText(/Sin movimientos/);
    const cards = region(page, 'Compras con tarjeta de esta semana');
    await expect(cards.getByRole('link', { name: 'Visa (1)' })).toHaveAttribute(
      'href',
      '/accounts/visa',
    );
    // Y se corrige desde aquí, sin ir a buscarla a la cuenta
    await cards.getByRole('button', { name: /^Editar Zapatos/ }).click();
    const purchase = page.getByRole('dialog', { name: 'Editar compra con tarjeta' });
    await expect(purchase.getByLabel('Nota (opcional)')).toHaveValue('Zapatos');
    await page.keyboard.press('Escape');
    await expect(purchase).toHaveCount(0);
    await expect(region(page, 'Mié 23')).toContainText('Pago de tarjeta');
    await expect(region(page, 'Vie 25')).toHaveText(/Sin movimientos/);
    await expect(region(page, 'Sáb 26')).toContainText('Pendiente');
    // Siete columnas en la pantalla grande; en las demás, una agenda
    const [first, last] = [region(page, 'Lun 21'), region(page, 'Dom 27')];
    const [a, b] = [await first.boundingBox(), await last.boundingBox()];
    expect(a?.y === b?.y).toBe(project.name === 'escritorio');
    await expectSound(page);
    // Lo pendiente se confirma al tocarlo; lo demás se edita
    await expect(page.getByRole('button', { name: /Toca para confirmar/ })).toHaveCount(1);
    await page.getByRole('button', { name: /^Editar Pago de Visa/ }).click();
    // Pagar la tarjeta es un egreso, no una transferencia más
    const dialog = page.getByRole('dialog', { name: 'Editar pago de tarjeta' });
    await expect(dialog.getByText('es un egreso. Baja lo que debes en Visa.')).toBeVisible();
    await expect(dialog.getByRole('radio')).toHaveCount(0);
    await expect(dialog.getByLabel('Monto', { exact: true })).toHaveClass(/expense/);
    await expectSound(page);
  });

  test('con «al comprar» la compra sale en su día y es el egreso', async ({ page }) => {
    await signedIn(page, {
      ...DATA,
      'GET /workspaces': ok([{ ...WORKSPACE, cardAccountingMode: 'ON_PURCHASE' }]),
    });
    await page.goto('/week');
    await expect(region(page, 'Mar 22')).toContainText('Casa');
    await expect(page.getByText('Compras con tarjeta de esta semana')).toHaveCount(0);
    await page.getByRole('button', { name: /^Editar Zapatos/ }).click();
    const dialog = page.getByRole('dialog', { name: 'Editar compra con tarjeta' });
    await expect(dialog.getByLabel('Nota (opcional)')).toHaveValue('Zapatos');
    await expect(dialog.getByRole('radio', { name: 'Egreso' })).toHaveCount(0);
    await expect(dialog.getByLabel('Monto', { exact: true })).toHaveClass(/expense/);
  });

  test('pasa de una semana a otra, también al cambiar de año', async ({ page }) => {
    let requests = 0;
    await signedIn(page, {
      ...DATA,
      'GET /reports/weekly': (route) => {
        requests++;
        return DATA['GET /reports/weekly'](route);
      },
    });
    await page.goto('/week');
    const title = page.getByRole('heading', { level: 1 });
    const next = page.getByRole('link', { name: 'Semana siguiente' });
    await expect(region(page, 'Lun 21')).toBeVisible();
    await next.click();
    await expect(title).toHaveText('Semana 28 dic – 3 ene');
    await expect(region(page, 'Dom 3')).toBeVisible();
    // Es del mismo mes: no hacía falta pedirla otra vez
    expect(requests).toBe(1);
    await next.click();
    await expect(title).toHaveText('Semana 4 – 10 ene');
    await expect(region(page, 'Lun 4')).toBeVisible();
    await page.getByRole('link', { name: 'Hoy' }).click();
    await expect(title).toHaveText('Semana 21 – 27 dic');
    await expect(page.getByText('No son un egreso todavía')).toBeVisible();
  });

  test('por mes muestra cada semana, y se entra en ella', async ({ page }) => {
    await signedIn(page, DATA);
    await page.goto('/week');
    await page.getByRole('link', { name: 'Mes', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Diciembre 2026');
    const weeks = region(page, 'Semanas del mes').getByRole('listitem');
    await expect(weeks).toHaveCount(5);
    await expect(weeks.nth(3)).toContainText('429.70');
    await expectSound(page);
    await weeks.nth(3).getByRole('link').click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Semana 21 – 27 dic');
  });

  test('quien solo consulta la ve sin poder tocarla', async ({ page }) => {
    await signedIn(page, { ...DATA, 'GET /workspaces': ok([{ ...WORKSPACE, role: 'VIEWER' }]) });
    await page.goto('/week');
    await expect(page.getByText('Pago de Visa')).toBeVisible();
    await expect(page.getByRole('button', { name: /Editar|Toca/ })).toHaveCount(0);
  });

  test('empieza en domingo si el espacio lo dice', async ({ page }) => {
    await signedIn(page, {
      ...DATA,
      'GET /workspaces': ok([{ ...WORKSPACE, weekStartsOn: 'SUNDAY' }]),
    });
    await page.goto('/week?date=2026-12-13');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Semana 13 – 19 dic');
  });
});
