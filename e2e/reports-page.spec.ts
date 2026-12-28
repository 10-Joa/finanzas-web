import { readFileSync } from 'node:fs';
import { Page, expect, test } from '@playwright/test';
import { Answer, WORKSPACE, expectSound, ok, problem, signedIn } from './support';

const ACCOUNT = { type: 'SAVINGS', currency: 'PEN', openingBalance: 0, archived: false };
const query = (route: Parameters<Answer>[0]) => new URL(route.request().url()).searchParams;
const AMOUNTS: Record<string, [number, number]> = {
  '2026-07': [3800, 3300],
  '2026-08': [4000, 3500],
  '2026-09': [3900, 4400],
  '2026-10': [4100, 3600],
  '2026-11': [4000, 3450],
  '2026-12': [4200, 2490],
};
/** Todos los meses del rango, como el servidor. Una cuenta sola tiene la décima parte. */
const monthly: Answer = (route) => {
  const [from, to] = ['from', 'to'].map((name) => query(route).get(name) ?? '');
  const by = query(route).has('accountId') ? 10 : 1;
  const months = [];
  for (let date = new Date(from); date <= new Date(to); date.setUTCMonth(date.getUTCMonth() + 1)) {
    const month = date.toISOString().slice(0, 7);
    const [income, expense] = (AMOUNTS[month] ?? [0, 0]).map((amount) => amount / by);
    months.push({ month, income, expense, net: income - expense });
  }
  return ok({ averageIncome: 1, averageExpense: 1, months })(route);
};
const DATA: Record<string, Answer> = {
  'GET /accounts': ok([
    { ...ACCOUNT, id: 'old', name: 'Vieja', archived: true },
    { ...ACCOUNT, id: 'cash', name: 'Efectivo', type: 'CASH' },
    { ...ACCOUNT, id: 'visa', name: 'Visa', type: 'CREDIT_CARD' },
  ]),
  'GET /reports/monthly': monthly,
  'GET /reports/by-category': ok({
    rows: [
      { categoryId: 'c-1', name: 'Diezmo', amount: 800, average: 780, variationPct: 2.56 },
      { name: 'Pago de tarjetas', amount: 1500, average: 1480, variationPct: 1.35 },
      { categoryId: 'c-2', name: 'Compras', amount: 150, average: 190, variationPct: -21.05 },
      { categoryId: 'c-3', name: 'Regalos', amount: 40, average: 0 },
    ],
  }),
  'GET /reports/card-purchases-by-category': ok({
    rows: [{ categoryId: 'c-9', name: 'Ropa', amount: 320 }],
  }),
  'GET /reports/commitments': ok({
    months: [
      { month: '2026-12', installments: 0, plannedPayments: 0, recurring: 0, total: 0 },
      { month: '2027-01', installments: 567, plannedPayments: 500, recurring: 3490, total: 4557 },
      { month: '2027-02', installments: 567, plannedPayments: 0, recurring: 3490, total: 4057 },
    ],
  }),
};
const figure = (page: Page, label: string) =>
  page.getByText(label, { exact: true }).locator('..').getByRole('definition').first();
const region = (page: Page, name: string) => page.getByRole('region', { name });
const period = (page: Page, name: string) => page.getByRole('link', { name, exact: true });

test.beforeEach(({ page }) => page.clock.setFixedTime(new Date('2026-12-24T15:00:00Z')));

test('seis meses: cifras, gráficos y sus montos', async ({ page }) => {
  await signedIn(page, DATA);
  await page.goto('/reports');
  await expect(page.getByText('Julio – diciembre 2026 · Mis finanzas')).toBeVisible();
  await expect(period(page, '6 meses')).toHaveAttribute('aria-current', 'true');
  await expect(figure(page, 'Ingresos (6 meses)')).toHaveText('S/ 24,000.00');
  await expect(figure(page, 'Egresos (6 meses)')).toHaveText('S/ 20,740.00');
  await expect(figure(page, 'Ahorro neto')).toHaveText('S/ 3,260.00');
  await expect(figure(page, 'Tasa de ahorro')).toHaveText('13.6 %');

  const flows = region(page, 'Ingresos y egresos por mes');
  await expect(flows).toContainText('Diciembre 2026 (en curso)');
  // Diciembre no cuenta: aún no termina
  await expect(flows).toContainText('Promedio al mes: S/ 3,960.00 de ingresos y S/ 3,650.00');
  await expect(flows).toContainText('Sale de 5 meses terminados.');
  await expect(flows.locator('.bar')).toHaveCount(12);
  await expect(flows.locator('.bar.open')).toHaveCount(2);

  // Al señalar un mes dice sus montos; un mes en rojo baja del cero
  const nets = region(page, 'Ahorro neto por mes');
  await expect(nets).toContainText('S/ 1,710.00');
  await nets.locator('.step').nth(2).hover();
  await expect(nets).toContainText(/Sep?tiembre 2026/);
  await expect(nets).toContainText('−S/ 500.00');
  await expect(nets.locator('.bar.down')).toHaveCount(1);
  const [september, october] = await Promise.all(
    [2, 3].map((i) => nets.locator('.bar').nth(i).boundingBox()),
  );
  expect(september?.y).toBeCloseTo((october?.y ?? 0) + (october?.height ?? 0), 0);

  // Los mismos montos en una tabla, para quien no ve el gráfico
  await flows.getByText('Ver los montos').click();
  await expect(flows.getByRole('row')).toHaveCount(7);
  await expect(flows.getByRole('row', { name: /Sep?tiembre 2026/ })).toContainText('−500.00');
  await expectSound(page);
});

test('el periodo va en la dirección, y lo que no depende de él no se vuelve a pedir', async ({
  page,
}) => {
  const asked: string[] = [];
  const count =
    (name: string): Answer =>
    (route) => {
      asked.push(`${name} ${query(route).get('from') ?? ''}`.trim());
      return DATA[`GET /reports/${name}`](route);
    };
  await signedIn(page, {
    ...DATA,
    'GET /reports/monthly': count('monthly'),
    'GET /reports/by-category': count('by-category'),
    'GET /reports/commitments': count('commitments'),
  });
  await page.goto('/reports');
  await expect(region(page, 'Lo que viene (estimado)')).toContainText('Enero 2027');
  await period(page, '3 meses').click();
  await expect(page).toHaveURL('/reports?period=3m');
  await expect(figure(page, 'Ingresos (3 meses)')).toHaveText('S/ 12,300.00');
  await period(page, 'Año').click();
  await expect(figure(page, 'Ingresos (12 meses)')).toHaveText('S/ 24,000.00');
  // Los seis meses de antes de empezar no bajan el promedio
  await expect(page.getByText('Sale de 5 meses terminados.')).toBeVisible();
  await expectSound(page);
  await period(page, 'Mes').click();
  await expect(figure(page, 'Ingresos (este mes)')).toHaveText('S/ 4,200.00');
  await expect(region(page, 'Ingresos y egresos por semana')).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL('/reports?period=year');
  await expect(figure(page, 'Ingresos (12 meses)')).toBeVisible();
  await period(page, '6 meses').click();
  await expect(page).toHaveURL('/reports');
  await expect(figure(page, 'Ingresos (6 meses)')).toBeVisible();
  expect(asked.filter((one) => !one.startsWith('monthly')).toSorted()).toEqual([
    'by-category 2026-12-01',
    'commitments',
  ]);
  expect(asked.filter((one) => one.startsWith('monthly'))).toEqual([
    'monthly 2026-07-01',
    'monthly 2026-10-01',
    'monthly 2026-01-01',
    'monthly 2026-12-01',
    'monthly 2026-01-01',
    'monthly 2026-07-01',
  ]);
});

test('un mes se ve por semanas, con la que está en curso', async ({ page }) => {
  const move = (id: string, date: string, type: string, amount: number, accountId = 'cash') => ({
    ...{ id, date, type, amount, accountId, currency: 'PEN', status: 'POSTED', version: 0 },
    ...{ createdAt: `${date}T10:00:00Z`, createdBy: 'p-1' },
  });
  const moves = [
    // De noviembre, aunque sea de la misma semana
    move('m-0', '2026-11-30', 'EXPENSE', 5000),
    move('m-1', '2026-12-02', 'INCOME', 4200),
    move('m-2', '2026-12-10', 'EXPENSE', 2000),
    move('m-3', '2026-12-22', 'EXPENSE', 490),
    move('m-4', '2026-12-22', 'EXPENSE', 70, 'visa'),
  ];
  const first = Date.UTC(2026, 10, 30);
  const days = Array.from({ length: 35 }, (_, i) => {
    const date = new Date(first + i * 86_400_000).toISOString().slice(0, 10);
    return { date, transactions: moves.filter((one) => one.date === date) };
  });
  const weeks = [0, 7, 14, 21, 28].map((i) => ({
    ...{ weekStart: days[i].date, income: 0, expense: 0, net: 0 },
  }));
  await signedIn(page, { ...DATA, 'GET /reports/weekly': ok({ days, weeks }) });
  await page.goto('/reports?period=month');
  const flows = region(page, 'Ingresos y egresos por semana');
  await expect(flows.locator('.step')).toHaveText(['1–6', '7–13', '14–20', '21–27', '28–31']);
  // Empieza en la semana de hoy, no en la última
  await expect(flows).toContainText('21 – 27 dic (en curso)');
  await expect(flows).toContainText('S/ 490.00');
  await expect(flows.locator('.bar.open')).toHaveCount(2);
  const nets = region(page, 'Ahorro neto por semana');
  await nets.locator('.step').first().hover();
  await expect(nets).toContainText('1 – 6 dic');
  await expect(nets).toContainText('S/ 4,200.00');
  await expect(nets.locator('.bar.down')).toHaveCount(2);
  await flows.getByText('Ver los montos').click();
  await expect(flows.getByRole('row', { name: /^7 – 13 dic/ })).toContainText('−2,000.00');
  await expectSound(page);
  // También de una sola cuenta: la Visa no tiene pagos
  await page.getByRole('combobox', { name: 'Cuenta' }).selectOption('Visa');
  await expect(page.getByText('Los egresos de «Visa»')).toBeVisible();
  await expect(nets).toHaveCount(0);
  await expect(flows.getByRole('row', { name: /^7 – 13 dic/ })).not.toContainText('2,000.00');
});

test('una cuenta cambia las cifras y los gráficos; lo demás dice que es de todas', async ({
  page,
}) => {
  let asked: (string | null)[] = [];
  await signedIn(page, {
    ...DATA,
    'GET /reports/monthly': (route) => {
      asked.push(query(route).get('accountId'));
      return monthly(route);
    },
  });
  await page.goto('/reports?period=3m');
  const account = page.getByRole('combobox', { name: 'Cuenta' });
  await expect(account.getByRole('option')).toHaveText([
    'Todas las cuentas',
    'Efectivo',
    'Visa',
    'Vieja · archivada',
  ]);
  await expect(page.getByText('De todas las cuentas')).toHaveCount(0);
  await account.selectOption('Efectivo');
  await expect(page).toHaveURL('/reports?period=3m&account=cash');
  await expect(figure(page, 'Ingresos (3 meses)')).toHaveText('S/ 1,230.00');
  await expect(page.getByText('De todas las cuentas')).toHaveCount(2);
  // Al cambiar el periodo sigue la misma cuenta
  await period(page, '6 meses').click();
  await expect(page).toHaveURL('/reports?account=cash');
  await expect(figure(page, 'Ingresos (6 meses)')).toHaveText('S/ 2,400.00');
  await expect(account).toHaveValue('cash');

  // De una tarjeta sola no se ahorra
  await account.selectOption('Visa');
  await expect(page.getByText('Los egresos de «Visa» son lo que pagaste')).toBeVisible();
  await expect(figure(page, 'Tasa de ahorro')).toHaveCount(0);
  await expect(region(page, 'Ahorro neto por mes')).toHaveCount(0);
  await expect(figure(page, 'Egresos (6 meses)')).toHaveText('S/ 2,074.00');
  await expectSound(page);

  // Al recargar sigue elegida, y una que no existe es como ninguna
  asked = [];
  await page.reload();
  await expect(account).toHaveValue('visa');
  await expect(figure(page, 'Egresos (6 meses)')).toHaveText('S/ 2,074.00');
  // Sin pasar antes por las cifras de todas
  expect(asked).toEqual(['visa']);
  await page.goto('/reports?account=no-existe');
  await expect(figure(page, 'Ingresos (6 meses)')).toHaveText('S/ 24,000.00');
  await expect(account).toHaveValue('');
});

test('qué suma depende de cómo cuenta las tarjetas el espacio', async ({ page }) => {
  let mode = 'ON_PAYMENT';
  await signedIn(page, {
    ...DATA,
    'GET /workspaces': (route) => ok([{ ...WORKSPACE, cardAccountingMode: mode }])(route),
  });
  await page.goto('/reports');
  await expect(page.getByText('cuentan cuando pagas la tarjeta')).toBeVisible();
  mode = 'ON_PURCHASE';
  await page.reload();
  await expect(page.getByText('cuentan el día que las haces')).toBeVisible();
  await page.goto('/reports?account=visa');
  await expect(page.getByText('son las compras que hiciste con la tarjeta')).toBeVisible();
});

test('categorías contra su promedio, y en qué se fue el pago de las tarjetas', async ({ page }, {
  project,
}) => {
  const asked: string[] = [];
  await signedIn(page, {
    ...DATA,
    'GET /reports/by-category': (route) => {
      asked.push(query(route).toString());
      return DATA['GET /reports/by-category'](route);
    },
  });
  await page.goto('/reports');
  const categories = region(page, 'Categorías: este mes y su promedio');
  await expect(categories).toContainText('Diciembre va por el día 24.');
  const rows = categories.getByRole('row');
  // La que más gastó va primero
  await expect(rows.nth(1)).toContainText('Pago de tarjetas');
  await expect(rows.nth(1)).toContainText('+1 %');
  await expect(rows.nth(3)).toContainText('−21 %');
  await expect(rows.nth(4)).toContainText('Nuevo');
  await expect(categories.getByRole('columnheader', { name: 'Promedio' })).toHaveCount(
    project.name.startsWith('movil') ? 0 : 1,
  );
  expect(asked).toEqual(['from=2026-12-01&to=2026-12-31&compare=avg6m']);

  const cards = categories.getByRole('button', { name: /Pago de tarjetas/ });
  await expect(cards).toHaveAttribute('aria-expanded', 'false');
  await cards.click();
  await expect(cards).toHaveAttribute('aria-expanded', 'true');
  await expect(categories.getByRole('list', { name: 'Compras con tarjeta' })).toContainText(
    /Ropa\s*320\.00/,
  );
  await expectSound(page);
  await cards.click();
  await expect(categories.getByText('Ropa')).toHaveCount(0);
});

test('con muchas categorías salen ocho, y se pueden ver todas', async ({ page }) => {
  const rows = Array.from({ length: 10 }, (_, i) => ({
    ...{ categoryId: `c-${i}`, name: `Categoría ${i}`, amount: 100 - i, average: 0 },
  }));
  await signedIn(page, { ...DATA, 'GET /reports/by-category': ok({ rows }) });
  await page.goto('/reports');
  const categories = region(page, 'Categorías: este mes y su promedio');
  await expect(categories.getByRole('row')).toHaveCount(9);
  await categories.getByRole('button', { name: 'Ver todas (10)' }).click();
  await expect(categories.getByRole('row')).toHaveCount(11);
});

test('lo que viene, mes a mes', async ({ page }) => {
  await signedIn(page, DATA);
  await page.goto('/reports');
  const coming = region(page, 'Lo que viene (estimado)').getByRole('listitem');
  await expect(coming.nth(0)).toContainText('Diciembre 2026 · lo que falta');
  await expect(coming.nth(0)).toContainText('Nada por pagar');
  await expect(coming.nth(1)).toContainText(
    'cuotas 567.00 + pagos programados 500.00 + fijos 3,490.00',
  );
  await expect(coming.nth(1)).toContainText('S/ 4,557.00');
  await expect(coming.nth(2)).toContainText('cuotas 567.00 + fijos 3,490.00');
});

test('si falta un tipo de cambio se escribe ahí mismo', async ({ page }) => {
  const sent: unknown[] = [];
  const answers: Record<string, Answer> = {
    ...DATA,
    'GET /accounts': ok([{ ...ACCOUNT, id: 'usd', name: 'Dólares', currency: 'USD' }]),
    'GET /recurring-rules': ok([
      {
        ...{ id: 'r-1', name: 'Renta', accountId: 'usd', active: true, type: 'EXPENSE' },
        ...{
          amount: 10,
          dayOfMonth: 5,
          startDate: '2026-01-05',
          categoryId: 'c',
          isEstimated: false,
        },
      },
    ]),
    'GET /reports/commitments': (route) =>
      sent.length > 0
        ? DATA['GET /reports/commitments'](route)
        : problem(422, 'EXCHANGE_RATE_REQUIRED', 'Tienes pagos en USD: registra su cambio')(route),
    'PUT /exchange-rates': (route) => {
      sent.push(route.request().postDataJSON());
      return ok({}, 201)(route);
    },
  };
  await signedIn(page, answers);
  await page.goto('/reports');
  const coming = region(page, 'Lo que viene (estimado)');
  const rate = coming.getByLabel('Tipo de cambio: PEN por 1 USD');
  const save = coming.getByRole('button', { name: 'Guardar tipo de cambio' });
  await expect(rate).toBeVisible();
  await expectSound(page);
  await rate.fill('0');
  await save.click();
  await expect(coming.getByText('Escribe el tipo de cambio, como 3.74.')).toBeVisible();
  expect(sent).toEqual([]);
  await rate.fill('3.74');
  await save.click();
  await expect(coming).toContainText('Enero 2027');
  await expect(rate).toHaveCount(0);
  expect(sent).toEqual([
    { fromCurrency: 'USD', toCurrency: 'PEN', date: '2026-12-24', rate: 3.74 },
  ]);

  // Quien solo consulta no puede guardarlo: ve por qué falta
  sent.length = 0;
  await page.unrouteAll();
  await signedIn(page, { ...answers, 'GET /workspaces': ok([{ ...WORKSPACE, role: 'VIEWER' }]) });
  await page.reload();
  await expect(coming).toContainText('Tienes pagos en USD');
  await expect(rate).toHaveCount(0);
});

test('exportar el periodo que se ve', async ({ page }) => {
  let fails = true;
  const asked: string[] = [];
  await signedIn(page, {
    ...DATA,
    'GET /reports/export.csv': (route) => {
      asked.push(query(route).toString());
      return fails
        ? problem(422, 'INVALID_RANGE', 'Ese rango no vale')(route)
        : route.fulfill({
            contentType: 'text/csv;charset=UTF-8',
            body: '\ufefffecha,nota\n2026-12-01,Año nuevo\n',
          });
    },
  });
  await page.goto('/reports?period=3m&account=cash');
  await expect(page.getByText('De todas las cuentas').first()).toBeVisible();
  const button = page.getByRole('button', { name: 'Exportar CSV' });
  await button.click();
  await expect(page.getByText('Ese rango no vale')).toBeVisible();
  fails = false;
  const [file] = await Promise.all([page.waitForEvent('download'), button.click()]);
  expect(file.suggestedFilename()).toBe('movimientos-2026-10-a-2026-12.csv');
  expect(readFileSync(await file.path(), 'utf8')).toBe('\ufefffecha,nota\n2026-12-01,Año nuevo\n');
  await expect(
    page.getByText('Descargado: octubre – diciembre 2026, de todas las cuentas.'),
  ).toBeVisible();
  await expect(page.getByText('Ese rango no vale')).toHaveCount(0);
  expect(asked).toEqual(Array(2).fill('from=2026-10-01&to=2026-12-31'));
});

test('sin movimientos, y con todo en rojo', async ({ page }) => {
  let months = [{ month: '2026-12', income: 0, expense: 0, net: 0 }];
  await signedIn(page, {
    'GET /reports/monthly': (route) => ok({ averageIncome: 0, averageExpense: 0, months })(route),
  });
  await page.goto('/reports');
  await expect(page.getByText('Sin movimientos en este periodo')).toBeVisible();
  await expect(figure(page, 'Tasa de ahorro')).toHaveText('—');
  await expect(page.getByText('Aún no hay gastos este mes.')).toBeVisible();
  await expect(page.getByText('No tienes pagos anotados para los próximos meses.')).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Cuenta' })).toHaveCount(0);
  await expectSound(page);

  months = [
    { month: '2026-11', income: 100, expense: 108, net: -8 },
    { month: '2026-12', income: 0, expense: 0, net: 0 },
  ];
  await page.reload();
  await expect(figure(page, 'Tasa de ahorro')).toHaveText('−8.0 %');
  await expect(page.getByText('Gastaste más de lo que ingresó.')).toBeVisible();
  await expect(page.getByText(/Promedio al mes/)).toHaveCount(0);
});

test('si una parte falla, las demás se ven y se puede reintentar', async ({ page }) => {
  let fails = true;
  await signedIn(page, {
    ...DATA,
    'GET /reports/monthly': (route) =>
      fails ? problem(500, 'INTERNAL_ERROR', 'x')(route) : monthly(route),
  });
  await page.goto('/reports');
  await expect(region(page, 'Lo que viene (estimado)')).toContainText('Enero 2027');
  await expect(page.getByText('Algo falló en el servidor')).toBeVisible();
  await expect(page.locator('app-figures')).toHaveCount(0);
  fails = false;
  await page.getByRole('button', { name: 'Reintentar' }).click();
  await expect(figure(page, 'Ingresos (6 meses)')).toHaveText('S/ 24,000.00');
});
