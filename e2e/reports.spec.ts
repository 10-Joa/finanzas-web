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

  test('marcar un pendiente como pagado, si alcanza', async ({ page }) => {
    let cash = 11;
    let paid = false;
    await signedIn(page, {
      ...DATA,
      'GET /accounts/balances': (route) => ok([balance('cash', cash)])(route),
      'GET /transactions': (route) =>
        ok({ items: query(route).get('status') === 'PLANNED' && !paid ? [WATER] : [] })(route),
      'POST /transactions/n-1/confirm': (route) => {
        // Con 11 no alcanza para 12: no debía pedirse
        expect(cash).toBe(12);
        paid = true;
        return ok({ ...WATER, status: 'POSTED', date: '2026-12-24' })(route);
      },
    });
    await page.goto('/summary');
    const pay = page.getByRole('button', { name: 'Marcar como pagado: Agua, 26 dic' });
    await pay.click();
    await expect(page.getByText('En «Mi efectivo» tienes S/ 11.00: no alcanza.')).toBeVisible();
    await expectSound(page);
    cash = 12;
    await pay.click();
    await expect(page.getByText('Marcado como pagado con fecha de hoy.')).toBeVisible();
    await expect(region(page, 'Pendientes')).toHaveCount(0);
  });

  test('si no se puede marcar, dice por qué', async ({ page }) => {
    await signedIn(page, {
      ...DATA,
      'POST /transactions/n-1/confirm': problem(422, 'TRANSACTION_NOT_PLANNED', 'Ya está pagado'),
    });
    await page.goto('/summary');
    await page.getByRole('button', { name: /^Marcar como pagado/ }).click();
    await expect(region(page, 'Pendientes').getByRole('alert')).toContainText('Ya está pagado');
  });

  test('quien solo consulta no puede marcar nada', async ({ page }) => {
    await signedIn(page, { ...DATA, 'GET /workspaces': ok([{ ...WORKSPACE, role: 'VIEWER' }]) });
    await page.goto('/summary');
    await expect(region(page, 'Pendientes')).toContainText('Agua');
    await expect(page.getByRole('button', { name: /Marcar|Editar/ })).toHaveCount(0);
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
    ]);
    await expect(figure(page, 'Neto de la semana')).toHaveText('−S/ 49.70');
    await expect(figure(page, 'Gasto diario promedio')).toHaveText('S/ 61.39');
    await expect(region(page, 'Lun 21')).toContainText('+380.00');
    await expect(region(page, 'Mar 22')).toContainText('Con tarjeta');
    await expect(region(page, 'Mar 22')).toContainText('Casa');
    await expect(region(page, 'Mié 23')).toContainText('Pago de tarjeta');
    await expect(region(page, 'Vie 25')).toHaveText(/Sin movimientos/);
    await expect(region(page, 'Sáb 26')).toContainText('Pendiente');
    await expect(page.getByText('no suma en los totales; cuenta cuando pagas')).toBeVisible();
    // Siete columnas en la pantalla grande; en las demás, una agenda
    const [first, last] = [region(page, 'Lun 21'), region(page, 'Dom 27')];
    const [a, b] = [await first.boundingBox(), await last.boundingBox()];
    expect(a?.y === b?.y).toBe(project.name === 'escritorio');
    await expectSound(page);
    await page.getByRole('button', { name: /^Editar Zapatos/ }).click();
    await expect(page.getByLabel('Nota (opcional)')).toHaveValue('Zapatos');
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
    await expect(page.getByText('no suma en los totales; cuenta')).toBeVisible();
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
    await expect(page.getByText('Zapatos')).toBeVisible();
    await expect(page.getByRole('button', { name: /Editar/ })).toHaveCount(0);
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
