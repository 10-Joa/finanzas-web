import { Page, expect, test } from '@playwright/test';
import { Answer, WORKSPACE, expectSound, ok, problem, signedIn } from './support';

const ACCOUNT = { type: 'SAVINGS', currency: 'PEN', openingBalance: 0, archived: false };
const TRIP = {
  ...{ id: 'trip', name: 'Viaje a Cusco', status: 'ACTIVE', currency: 'PEN', priority: 0 },
  ...{ targetAmount: 3000, targetFromItems: false, targetDate: '2027-07-01' },
  ...{ datePrecision: 'MONTH', linkedAccountId: 'save', saved: 900, remaining: 2100 },
  ...{ progressPct: 30, destination: 'Cusco, Perú', durationLabel: '6 días' },
  motivationQuote: 'Quiero ver el amanecer en Machu Picchu.',
};
const CAR = { id: 'car', name: 'Auto', status: 'IDEA', currency: 'PEN', priority: 0, saved: 0 };
const TRIP_PROGRESS = {
  ...{ averageMonthly: 150, requiredMonthly: 300, onTrack: false, monthsToGoal: 14 },
  ...{ estimatedDate: '2028-02-01', progressPct: 30, remaining: 2100, saved: 900 },
};
const CONTRIBUTIONS = [
  { id: 'c-3', date: '2026-12-10', amount: 500, note: 'Gratificación', transactionId: 't-3' },
  { id: 'c-2', date: '2026-12-02', amount: 200 },
  { id: 'c-1', date: '2026-11-05', amount: 150 },
  { id: 'c-0', date: '2026-10-05', amount: 50 },
];
const FLIGHTS = { id: 'flights', name: 'Pasajes', amount: 800, sortOrder: 0 };
const PEAK = {
  ...{ id: 'peak', name: 'Machu Picchu', estimatedCost: 450, note: '1 día' },
  ...{ visited: false, sortOrder: 0 },
};
const terms = (years?: number) => ({
  ...{ remaining: 2100, averageMonthly: 150 },
  options: [
    { years: 1, requiredMonthly: 175, reachable: false },
    { years: 2, requiredMonthly: 87.5, reachable: true },
  ],
  custom: years ? { years, requiredMonthly: 43.75, reachable: true } : undefined,
});
const query = (url: string, name: string) => Number(new URL(url).searchParams.get(name) ?? 0);
const summary = (...goals: object[]) =>
  ok({ totalSaved: 900, activeGoals: goals.length, goals: goals });

const DATA: Record<string, Answer> = {
  'GET /accounts': ok([
    { ...ACCOUNT, id: 'visa', name: 'Visa', type: 'CREDIT_CARD' },
    { ...ACCOUNT, id: 'usd', name: 'Dólares', currency: 'USD' },
    { ...ACCOUNT, id: 'cash', name: 'Efectivo', type: 'CASH' },
    { ...ACCOUNT, id: 'save', name: 'Ahorros' },
  ]),
  'GET /accounts/balances': ok([
    { accountId: 'cash', balance: 800 },
    { accountId: 'save', balance: 700 },
    { accountId: 'usd', balance: 100 },
  ]),
  'GET /exchange-rates': ok([
    { id: 'r', fromCurrency: 'USD', toCurrency: 'PEN', rate: 4, date: '2026-12-01' },
  ]),
  'GET /savings/summary': summary(CAR, TRIP),
  'GET /savings/goals': ok([CAR, TRIP]),
  'GET /savings/goals/trip/progress': ok(TRIP_PROGRESS),
  'GET /savings/goals/car/progress': ok({ averageMonthly: 0, saved: 0 }),
  'GET /savings/goals/trip/contributions': ok(CONTRIBUTIONS),
  'GET /savings/goals/car/contributions': ok([]),
  'GET /savings/goals/trip/items': ok([FLIGHTS]),
  'GET /savings/goals/car/items': ok([]),
  'GET /savings/goals/trip/places': ok([PEAK]),
  'GET /savings/goals/car/places': ok([]),
  'GET /savings/goals/trip/projection': (route) => {
    const monthly = query(route.request().url(), 'monthly');
    const months = Math.ceil(2100 / monthly);
    return ok({ monthly, months, estimatedDate: '2027-07-01' })(route);
  },
  'GET /savings/goals/trip/term-options': (route) =>
    ok(terms(query(route.request().url(), 'years')))(route),
};
const capture =
  (sent: unknown[], answer: Answer): Answer =>
  (route) => {
    sent.push(route.request().postDataJSON());
    return answer(route);
  };
const list = (page: Page) => page.getByRole('list', { name: 'Tus metas' });
const region = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const see = (page: Page, view: 'Aportes' | 'Simulador' | 'Ficha y gastos') =>
  page.getByRole('radio', { name: view }).click();
const figure = (page: Page, label: string) =>
  page
    .getByRole('term')
    .filter({ hasText: new RegExp(`^${label}$`) })
    .locator('..');

test.beforeEach(({ page }) => page.clock.setFixedTime(new Date('2026-12-24T15:00:00Z')));

test('la lista y el detalle: dos pantallas en el celular, una al lado de otra en la grande', async ({
  page,
}, { project }) => {
  await signedIn(page, DATA);
  await page.goto('/goals');
  await expect(page.getByText('Ahorro total en tus metas: S/ 900.00')).toBeVisible();
  const [trip, car] = [
    list(page).getByRole('listitem').first(),
    list(page).getByRole('listitem').last(),
  ];
  // La más nueva arriba
  await expect(trip).toContainText('S/ 900.00 de S/ 3,000.00 (30 %)');
  await expect(trip).toContainText('Cusco, Perú · julio 2027');
  await expect(trip).toContainText('En marcha');
  await expect(car).toContainText('Sin monto todavía');
  await expect(car).toContainText('Idea');
  await expect(trip.locator('app-progress-bar')).toHaveCount(1);
  await expect(car.locator('app-progress-bar')).toHaveCount(0);
  const title = page.getByRole('heading', { level: 2, name: 'Viaje a Cusco' });
  const wide = project.name === 'escritorio';
  await expect(title).toBeVisible({ visible: wide });
  await expectSound(page);

  await trip.getByRole('link').click();
  await expect(title).toBeVisible();
  await expect(list(page)).toBeVisible({ visible: wide });
  await expect(page.getByRole('link', { name: 'Se guarda en Ahorros' })).toHaveAttribute(
    'href',
    '/accounts/save',
  );
  await expect(figure(page, 'Ahorrado')).toContainText('S/ 900.00');
  await expect(figure(page, 'Meta')).toContainText(
    'S/ 800.00 en gastos y S/ 2,200.00 sin repartir.',
  );
  await expect(figure(page, 'Falta')).toContainText('Quedan 7 meses hasta julio 2027.');
  await expect(figure(page, 'Llegarías en')).toContainText(
    'Febrero 2028Con tu promedio de S/ 150.00 al mes.',
  );
  await expect(
    page.getByText(
      'Para llegar en julio 2027 necesitas aportar S/ 300.00 al mes, pero tu promedio de los últimos 6 meses es S/ 150.00.',
    ),
  ).toHaveClass(/warning/);
  await expect(region(page, 'Aportes mes a mes')).toContainText(
    'En estos 6 meses juntaste S/ 900.00: un promedio de S/ 150.00 al mes.',
  );
  await expectSound(page);
  if (!wide) {
    await page.getByRole('link', { name: 'Todas las metas' }).click();
    await expect(list(page)).toBeVisible();
    await expect(title).toBeHidden();
  }
});

test('crear una meta solo con el nombre, y con monto y fecha', async ({ page }) => {
  const sent: unknown[] = [];
  const goals: object[] = [CAR];
  await signedIn(page, {
    ...DATA,
    'GET /savings/summary': (route) => summary(...goals)(route),
    'POST /savings/goals': (route) => {
      sent.push(route.request().postDataJSON());
      goals.push(TRIP);
      return ok(TRIP, 201)(route);
    },
  });
  await page.goto('/goals');
  await button(page, '+ Nueva meta').click();
  await button(page, 'Crear meta').click();
  await expect(page.getByText('Escribe un nombre.')).toBeVisible();
  await expect(page.getByText('Elige un estado.')).toBeVisible();
  await expect(page.getByLabel('Estado').getByRole('option')).toHaveText([
    'Elige un estado',
    ...['Idea', 'En marcha', 'En pausa', 'Lograda', 'Cancelada'],
  ]);
  await page.getByLabel('Estado').selectOption('Idea');
  await expect(page.getByText('Aún lo estás pensando.')).toBeVisible();
  await expectSound(page);
  await page.getByLabel('Nombre', { exact: true }).fill('Viaje a Cusco');
  await page.getByLabel(/^¿Cuánto quieres juntar/).fill('3000');
  await expect(page.getByText('Como ya tiene un monto, empezará «En marcha».')).toBeVisible();
  await page.getByLabel('Mes', { exact: true }).selectOption('Julio');
  await button(page, 'Crear meta').click();
  await expect(page.getByText('Elige el mes y el año.')).toBeVisible();
  await page.getByLabel('Año', { exact: true }).selectOption('2026');
  await expect(page.getByText('Ese mes ya pasó.')).toBeVisible();
  await page.getByLabel('Año', { exact: true }).selectOption('2027');
  await button(page, 'Crear meta').click();
  await expect(page.getByText('Meta creada.')).toBeVisible();
  await expect(page).toHaveURL(/goal=trip/);
  expect(sent).toEqual([
    {
      ...{ name: 'Viaje a Cusco', status: 'IDEA', targetAmount: 3000, currency: 'PEN' },
      ...{ targetDate: '2027-07-01', datePrecision: 'MONTH' },
    },
  ]);
});

test('editar conserva lo que no se toca y no deja volver a un estado anterior', async ({
  page,
}) => {
  const sent: unknown[] = [];
  await signedIn(page, { ...DATA, 'PUT /savings/goals/trip': capture(sent, ok(TRIP)) });
  await page.goto('/goals?goal=trip');
  await button(page, 'Editar meta').click();
  await expect(
    page.getByRole('option', { name: 'Idea (ya tiene monto o aportes)' }),
  ).toBeDisabled();
  await expectSound(page);
  await page.getByLabel(/^Aporte al mes que planeas/).fill('250');
  await page.getByLabel(/^Interés anual/).fill('5');
  await page.getByLabel('Estado').selectOption('En pausa');
  await button(page, 'Guardar cambios').click();
  await expect(page.getByText('Cambios guardados.')).toBeVisible();
  expect(sent).toEqual([
    {
      ...{ name: 'Viaje a Cusco', status: 'PAUSED', targetAmount: 3000, currency: 'PEN' },
      ...{ targetDate: '2027-07-01', datePrecision: 'MONTH', linkedAccountId: 'save' },
      ...{ plannedMonthly: 250, expectedReturnRate: 0.05 },
    },
  ]);
});

test('un aporte mueve dinero, no más del que hay, y dice cómo queda la meta', async ({ page }) => {
  const sent: unknown[] = [];
  await signedIn(page, {
    ...DATA,
    'POST /savings/goals/trip/contributions': capture(sent, ok(CONTRIBUTIONS[0], 201)),
  });
  await page.goto('/goals?goal=trip');
  await button(page, '+ Agregar aporte').click();
  await expect(page.getByText('no cuenta como gasto')).toBeVisible();
  await expect(page.getByLabel('Hacia')).toHaveValue('save');
  await page.getByLabel('Monto (PEN)').fill('800.01');
  await button(page, 'Guardar aporte').click();
  await expect(page.getByText('En «Efectivo» tienes S/ 800.00: no alcanza.')).toBeVisible();
  await page.getByLabel('Monto (PEN)').fill('300');
  await expect(
    page.getByText('Quedarás con S/ 1,200.00 de S/ 3,000.00 (40 %). Faltarán S/ 1,800.00.'),
  ).toBeVisible();
  await expectSound(page);
  await button(page, 'Guardar aporte').click();
  await expect(page.getByText('Aporte guardado.')).toBeVisible();
  expect(sent).toEqual([
    { amount: 300, date: '2026-12-24', fromAccountId: 'cash', toAccountId: 'save' },
  ]);
});

test('desde dólares pide el tipo de cambio y mira el saldo en esa moneda', async ({ page }) => {
  const sent: unknown[] = [];
  await signedIn(page, {
    ...DATA,
    'POST /savings/goals/trip/contributions': capture(sent, ok(CONTRIBUTIONS[0], 201)),
  });
  await page.goto('/goals?goal=trip');
  await button(page, '+ Agregar aporte').click();
  await page.getByLabel('Desde').selectOption('Dólares (USD)');
  await expect(page.getByLabel('Tipo de cambio: PEN por 1 USD')).toHaveValue(/^4/);
  await page.getByLabel('Monto (PEN)').fill('401');
  await button(page, 'Guardar aporte').click();
  await expect(page.getByText(/En «Dólares \(USD\)» tienes .*100\.00: no alcanza\./)).toBeVisible();
  await page.getByLabel('Monto (PEN)').fill('200');
  await expect(page.getByText(/^Saldrán .*50\.00\.$/)).toBeVisible();
  await button(page, 'Guardar aporte').click();
  await expect(page.getByText('Aporte guardado.')).toBeVisible();
  expect(sent).toEqual([
    expect.objectContaining({ amount: 200, fromAccountId: 'usd', exchangeRate: 0.25 }),
  ]);
});

test('solo apuntarlo no mira saldos, y al llegar al monto celebra', async ({ page }) => {
  const sent: unknown[] = [];
  await signedIn(page, {
    ...DATA,
    'POST /savings/goals/trip/contributions': capture(sent, ok(CONTRIBUTIONS[0], 201)),
  });
  await page.goto('/goals?goal=trip');
  await button(page, '+ Agregar aporte').click();
  await page.getByRole('radio', { name: 'Solo apuntarlo' }).click();
  await expect(page.getByText('No cambia el saldo de tus cuentas')).toBeVisible();
  await page.getByLabel('Monto (PEN)').fill('2100');
  await expect(page.getByText('¡Con esto llegas a tu meta!')).toBeVisible();
  await button(page, 'Guardar aporte').click();
  await expect(page.getByText('¡Meta lograda!')).toBeVisible();
  expect(sent).toEqual([{ amount: 2100, date: '2026-12-24' }]);
});

test('retirar: no más de lo ahorrado, y una meta lograda sigue lograda', async ({ page }) => {
  const [sent, saved]: unknown[][] = [[], []];
  const done = { ...TRIP, saved: 3000, remaining: 0, progressPct: 100 };
  await signedIn(page, {
    ...DATA,
    'GET /accounts/balances': ok([{ accountId: 'save', balance: 5000 }]),
    'GET /savings/summary': summary(done),
    'PUT /savings/goals/trip': capture(saved, ok(done)),
    'POST /savings/goals/trip/contributions': capture(sent, ok(CONTRIBUTIONS[0], 201)),
  });
  await page.goto('/goals?goal=trip');
  await expect(page.getByText('¡Lo lograste!')).toBeVisible();
  await expect(button(page, '+ Agregar aporte')).toHaveCount(0);
  await expectSound(page);
  await button(page, 'Retirar').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Desde')).toHaveValue('save');
  await dialog.getByLabel('Monto (PEN)').fill('3000.01');
  await dialog.getByRole('button', { name: 'Retirar' }).click();
  await expect(
    dialog.getByText('En esta meta hay S/ 3,000.00: no puedes retirar más.'),
  ).toBeVisible();
  await dialog.getByLabel('Monto (PEN)').fill('3000');
  await dialog.getByRole('button', { name: 'Retirar' }).click();
  await expect(page.getByText('Retiro guardado.')).toBeVisible();
  expect(saved).toEqual([expect.objectContaining({ status: 'ACHIEVED', targetAmount: 3000 })]);
  expect(sent).toEqual([
    { amount: -3000, date: '2026-12-24', fromAccountId: 'save', toAccountId: 'cash' },
  ]);
});

test('un apunte se corrige y se elimina; el que movió dinero, con su transferencia', async ({
  page,
}) => {
  const sent: string[] = [];
  const note =
    (what: string): Answer =>
    (route) => {
      sent.push(what);
      return ok()(route);
    };
  await signedIn(page, {
    ...DATA,
    'POST /savings/goals/trip/contributions': (route) => {
      sent.push(`nuevo ${(route.request().postDataJSON() as { amount: number }).amount}`);
      return ok({ id: 'c-9' }, 201)(route);
    },
    'DELETE /savings/goals/trip/contributions/c-2': note('borra c-2'),
    'DELETE /transactions/t-3': note('borra t-3'),
  });
  await page.goto('/goals?goal=trip');
  const mine = region(page, 'Tus aportes');
  await expect(mine).toContainText('Solo apuntado');
  await mine.getByRole('button', { name: 'Editar aporte, 2 dic, S/ 200.00' }).click();
  await page.getByLabel('Monto (PEN)').fill('250');
  await expect(page.getByText('Quedarás con S/ 950.00 de S/ 3,000.00')).toBeVisible();
  await button(page, 'Guardar cambios').click();
  await expect(page.getByText('Cambios guardados.')).toBeVisible();
  await mine.getByRole('button', { name: 'Eliminar gratificación, 10 dic, S/ 500.00' }).click();
  await expect(page.getByText('el dinero vuelve a la cuenta de donde salió')).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Eliminar' }).click();
  await expect(page.getByText('Aporte eliminado.')).toBeVisible();
  // Primero el nuevo: si falla lo segundo, no se pierde nada
  expect(sent).toEqual(['nuevo 250', 'borra c-2', 'borra t-3']);
});

test('no deja eliminar un aporte que un retiro ya usó', async ({ page }) => {
  await signedIn(page, {
    ...DATA,
    'GET /savings/summary': summary({ ...TRIP, saved: 100 }),
  });
  await page.goto('/goals?goal=trip');
  await page.getByRole('button', { name: /^Eliminar gratificación/ }).click();
  await expect(page.getByText('Hay retiros que usan ese dinero')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('el simulador: mover la barra, otro plazo y planear ese aporte', async ({ page }) => {
  const sent: unknown[] = [];
  const asked: number[] = [];
  await signedIn(page, {
    ...DATA,
    'GET /savings/goals/trip/projection': (route) => {
      asked.push(query(route.request().url(), 'monthly'));
      return DATA['GET /savings/goals/trip/projection'](route);
    },
    'PUT /savings/goals/trip': capture(sent, ok(TRIP)),
  });
  await page.goto('/goals?goal=trip');
  await button(page, 'Probar otros montos ›').click();
  const simulator = region(page, 'Simulador');
  await expect(simulator).toContainText('Con S/ 150.00 al mes llegarías en');
  await expect(simulator).toContainText('Para llegar en julio 2027S/ 300.00 al mes');
  asked.length = 0;
  const bar = page.getByRole('slider');
  await bar.fill('200');
  await bar.fill('250');
  await bar.fill('300');
  await expect(simulator).toContainText('Con S/ 300.00 al mes llegarías enJulio 2027 · 7 meses');
  // Mientras se mueve no se pregunta por cada paso
  expect(asked).toEqual([300]);
  const terms = region(page, '¿En cuánto tiempo la quieres?');
  await expect(terms.getByRole('listitem')).toHaveCount(2);
  await expect(terms.getByRole('listitem').last()).toContainText('Te alcanza');
  await page.getByLabel('Otro plazo (años)').fill('200');
  await expect(terms).toContainText('Escribe los años, de 0.1 a 100.');
  await page.getByLabel('Otro plazo (años)').fill('4');
  await expect(terms.getByRole('listitem').filter({ hasText: '4 años' })).toContainText('S/ 43.75');
  await expectSound(page);
  await button(page, 'Planear S/ 300.00 al mes').click();
  await expect(page.getByText('Aporte al mes guardado.')).toBeVisible();
  expect(sent).toEqual([expect.objectContaining({ plannedMonthly: 300, targetAmount: 3000 })]);
});

test('con aportes de pocos meses no habla de un promedio que nadie eligió', async ({ page }) => {
  const sent: unknown[] = [];
  const early = { ...TRIP, saved: 200, remaining: 2800, progressPct: 6.7 };
  await signedIn(page, {
    ...DATA,
    'GET /savings/summary': summary(early),
    'GET /savings/goals/trip/progress': ok({ ...TRIP_PROGRESS, averageMonthly: 33.33 }),
    'GET /savings/goals/trip/contributions': ok([{ id: 'c', date: '2026-12-02', amount: 200 }]),
    'PUT /savings/goals/trip': capture(sent, ok(early)),
  });
  await page.goto('/goals?goal=trip');
  await expect(figure(page, 'Llegarías en')).toContainText('Aún no se sabe');
  await expect(page.getByText('En estos 6 meses juntaste S/ 200.00.')).toBeVisible();
  await expect(
    page.getByText('Para llegar en julio 2027 necesitas aportar S/ 300.00 al mes.'),
  ).not.toHaveClass(/warning/);
  await see(page, 'Simulador');
  const simulator = region(page, 'Simulador');
  await expect(simulator).toContainText('al mes llegarías en');
  await expect(page.getByRole('listitem').filter({ hasText: '2 años' })).toContainText('87.50');
  await expect(page.getByText('✓ Te alcanza')).toHaveCount(0);
  await expect(page.getByText(/33.33|como hasta ahora/)).toHaveCount(0);

  // Con un monto planeado se compara con ese
  await page.route('**/api/v1/savings/summary', summary({ ...early, plannedMonthly: 250 }));
  await page.reload();
  await expect(figure(page, 'Llegarías en')).toContainText('Con los S/ 250.00 al mes que planeas.');
  await expect(page.getByText('S/ 300.00 al mes, pero planeas S/ 250.00.')).toHaveClass(/warning/);
});

test('los gastos son partes de la meta: lo dice al escribir y en rojo si se pasan', async ({
  page,
}) => {
  const sent: unknown[] = [];
  const items: object[] = [FLIGHTS];
  await signedIn(page, {
    ...DATA,
    'GET /savings/goals/trip/items': (route) => ok(items)(route),
    'POST /savings/goals/trip/items': (route) => {
      sent.push(route.request().postDataJSON());
      items.push({ id: 'hotel', name: 'Hotel', amount: 2500, sortOrder: 1 });
      return ok(items[1], 201)(route);
    },
  });
  await page.goto('/goals?goal=trip');
  await see(page, 'Ficha y gastos');
  const costs = region(page, '¿En qué se irá el dinero?');
  await expect(costs).toContainText(
    'De S/ 3,000.00: S/ 800.00 en gastos y S/ 2,200.00 sin repartir.',
  );
  await expect(costs.getByRole('listitem')).toContainText('26.7 % de tu meta');
  await expectSound(page);
  await button(page, '+ Agregar gasto').click();
  await expect(page.getByText('Quedan S/ 2,200.00 sin repartir')).toBeVisible();
  await page.getByLabel('¿En qué?').fill('Hotel');
  await page.getByLabel('Monto (PEN)').fill('1000');
  await expect(page.getByText('Quedarían S/ 1,200.00 sin repartir')).toBeVisible();
  await page.getByLabel('Monto (PEN)').fill('2500');
  await expect(
    page.getByText('tus gastos suman S/ 3,300.00: S/ 300.00 más que tu meta de S/ 3,000.00'),
  ).toHaveClass(/warning/);
  await expectSound(page);
  await button(page, 'Agregar').click();
  await expect(page.getByText('Gasto agregado.')).toBeVisible();
  await expect(page.getByText('Tus gastos suman S/ 3,300.00')).toBeVisible();
  expect(sent).toEqual([{ name: 'Hotel', amount: 2500 }]);
});

test('sin monto escrito, la meta vale la suma de sus gastos y editarla no lo fija', async ({
  page,
}) => {
  const sent: unknown[] = [];
  const free = { ...TRIP, targetAmount: 800, targetFromItems: true, remaining: 0 };
  await signedIn(page, {
    ...DATA,
    'GET /savings/summary': summary({ ...free, saved: 100, remaining: 700, progressPct: 12.5 }),
    'PUT /savings/goals/trip': capture(sent, ok(free)),
  });
  await page.goto('/goals?goal=trip');
  await expect(figure(page, 'Meta')).toContainText('S/ 800.00La suma de sus gastos.');
  await button(page, 'Editar meta').click();
  await expect(page.getByText('Ahora vale S/ 800.00, la suma de sus gastos.')).toBeVisible();
  await expect(page.getByLabel(/^¿Cuánto quieres juntar/)).toHaveValue('');
  await button(page, 'Guardar cambios').click();
  await expect(page.getByText('Cambios guardados.')).toBeVisible();
  expect(sent).toHaveLength(1);
  expect(sent[0]).not.toHaveProperty('targetAmount');
});

test('la ficha: foto reducida, frase y lugares por visitar', async ({ page }) => {
  const photo = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    'base64',
  );
  let cover = false;
  const uploads: string[] = [];
  const visits: unknown[] = [];
  await signedIn(page, {
    ...DATA,
    'GET /savings/summary': (route) =>
      summary({ ...TRIP, coverUrl: cover ? '/api/v1/savings/goals/trip/cover?v=1' : undefined })(
        route,
      ),
    'GET /savings/goals/trip/cover': (route) =>
      route.fulfill({ contentType: 'image/png', body: photo }),
    'POST /savings/goals/trip/cover': (route) => {
      uploads.push(route.request().postDataBuffer()?.toString('latin1') ?? '');
      cover = true;
      return ok(TRIP)(route);
    },
    'PUT /savings/goals/trip/places/peak': capture(visits, ok({ ...PEAK, visited: true })),
  });
  await page.goto('/goals?goal=trip');
  await see(page, 'Ficha y gastos');
  await expect(page.getByText('Quiero ver el amanecer en Machu Picchu.')).toBeVisible();
  const input = page.locator('input[type=file]');
  await input.setInputFiles({ name: 'nota.txt', mimeType: 'text/plain', buffer: Buffer.from('x') });
  await expect(page.getByText('No se pudo abrir esa imagen.')).toBeVisible();
  await input.setInputFiles({ name: 'foto.png', mimeType: 'image/png', buffer: photo });
  await expect(page.getByRole('img', { name: 'Foto de Viaje a Cusco' })).toBeVisible();
  expect(uploads).toHaveLength(1);
  expect(uploads[0]).toContain('Content-Type: image/jpeg');
  await expect(button(page, 'Quitar foto')).toBeVisible();

  await expect(page.getByText('Visitaste 0 de 1.')).toBeVisible();
  await page.getByRole('checkbox', { name: 'Machu Picchu' }).check();
  await expect.poll(() => visits).toHaveLength(1);
  expect(visits[0]).toMatchObject({ name: 'Machu Picchu', visited: true, estimatedCost: 450 });
  await expectSound(page);
});

test('la foto se ve entera, también una vertical de celular', async ({ page }) => {
  const [width, height] = [900, 1600];
  await signedIn(page, {
    ...DATA,
    'GET /savings/summary': summary({ ...TRIP, coverUrl: '/api/v1/savings/goals/trip/cover?v=1' }),
    'GET /savings/goals/trip/cover': (route) =>
      route.fulfill({
        contentType: 'image/svg+xml',
        body: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="teal"/></svg>`,
      }),
  });
  await page.goto('/goals?goal=trip');
  await see(page, 'Ficha y gastos');
  const image = page.getByRole('img', { name: 'Foto de Viaje a Cusco' });
  await expect(image).toBeVisible();
  const none = { width: 0, height: 0 };
  const box = (await image.boundingBox()) ?? none;
  const frame = (await page.locator('app-goal-photo').boundingBox()) ?? none;
  // Ni deformada ni recortada por su marco
  expect(box.width / box.height).toBeCloseTo(width / height, 1);
  expect(box.height).toBeLessThanOrEqual(frame.height + 1);
  expect(box.width).toBeLessThanOrEqual(frame.width + 1);
});

test('buscar y filtrar: los cinco estados siempre, las logradas abajo', async ({ page }) => {
  await signedIn(page, {
    ...DATA,
    'GET /savings/summary': summary(CAR, { ...TRIP, saved: 3000, remaining: 0, progressPct: 100 }),
  });
  await page.goto('/goals');
  await expect(list(page).getByRole('listitem').first()).toContainText('Auto');
  await expect(list(page).getByRole('heading', { name: 'Logradas' })).toBeVisible();
  await expect(page.getByLabel('Mostrar').getByRole('option')).toHaveText([
    'Todos los estados (2)',
    ...['Idea (1)', 'En marcha (0)', 'En pausa (0)', 'Lograda (1)', 'Cancelada (0)'],
  ]);
  await page.getByLabel('Buscar meta').fill('peru');
  await expect(list(page).getByRole('listitem')).toHaveCount(1);
  await expect(page.getByRole('status').filter({ hasText: '1 meta' })).toBeVisible();
  await page.getByLabel('Buscar meta').fill('nada');
  await expect(page.getByText('Ninguna meta coincide.')).toBeVisible();
});

test('una idea sin monto no muestra 0 %, y el simulador pide un monto', async ({ page }) => {
  await signedIn(page, DATA);
  await page.goto('/goals?goal=car');
  await expect(figure(page, 'Meta')).toContainText('Sin monto');
  await expect(page.getByText(/(^|\D)0 %/)).toHaveCount(0);
  await expect(page.getByText('Aún no hay aportes.')).toBeVisible();
  await expectSound(page);
  await see(page, 'Simulador');
  await region(page, 'Simulador')
    .or(page.locator('app-goal-simulator'))
    .getByRole('button')
    .click();
  await expect(page.getByRole('dialog', { name: 'Editar meta' })).toBeVisible();
});

test('quien solo mira no puede cambiar nada', async ({ page }) => {
  await signedIn(page, { ...DATA, 'GET /workspaces': ok([{ ...WORKSPACE, role: 'VIEWER' }]) });
  await page.goto('/goals?goal=trip');
  await expect(region(page, 'Tus aportes')).toBeVisible();
  const actions = page
    .getByRole('main')
    .getByRole('button', { name: /Editar|Eliminar|Agregar|Retirar|Marcar|Nueva/ });
  await expect(actions).toHaveCount(0);
  await see(page, 'Ficha y gastos');
  await expect(page.getByRole('checkbox', { name: 'Machu Picchu' })).toBeDisabled();
  await expect(actions).toHaveCount(0);
  await see(page, 'Simulador');
  await expect(page.getByRole('slider')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Planear/ })).toHaveCount(0);
});

test('eliminar una meta avisa qué pasa con el dinero', async ({ page }) => {
  await signedIn(page, { ...DATA, 'DELETE /savings/goals/trip': ok() });
  await page.goto('/goals?goal=trip');
  await button(page, 'Eliminar').click();
  await expect(page.getByText('Los S/ 900.00 no se pierden')).toBeVisible();
  await button(page, 'Eliminar meta').click();
  await expect(page.getByText('Meta eliminada.')).toBeVisible();
  await expect(page).toHaveURL('/goals');
});

test('sin metas, y si falla la carga', async ({ page }) => {
  await signedIn(page);
  await page.goto('/goals');
  await expect(page.getByText('Aún no tienes metas')).toBeVisible();
  await page.route('**/api/v1/savings/summary', problem(500, 'INTERNAL', 'Falló.'));
  await page.reload();
  await expect(page.getByRole('button', { name: 'Reintentar' })).toBeVisible();
});

test('el resumen dice lo ahorrado ese mes, y sin el módulo no lo pide', async ({ page }) => {
  const month = { month: '2026-12', income: 2000, expense: 500, net: 1500, savingsRate: 0.75 };
  const report = ok({ averageIncome: 0, averageExpense: 0, months: [month] });
  await signedIn(page, {
    ...DATA,
    'GET /reports/monthly': report,
    // Una sola petición, no una por meta
    'GET /savings/contributions/totals': (route) => {
      const month = new URL(route.request().url()).searchParams.get('month');
      return ok([{ goalId: 'trip', amount: month === '2026-12' ? 700 : 150 }])(route);
    },
    'GET /savings/goals/trip/contributions': problem(500, 'INTERNAL', 'No hace falta.'),
  });
  await page.goto('/summary');
  const saved = figure(page, 'Ahorrado este mes');
  await expect(saved).toContainText('S/ 700.00');
  await expect(saved).toContainText('No es un gasto: sigue siendo tu dinero.');
  await expect(figure(page, 'Te queda en total')).toBeVisible();
  await expectSound(page);
  await page.goto('/summary?month=2026-11');
  await expect(figure(page, 'Ahorrado ese mes')).toContainText('S/ 150.00');
  await figure(page, 'Ahorrado ese mes').getByRole('button').click();
  await expect(page).toHaveURL('/goals');

  await page.route('**/api/v1/workspaces', ok([{ ...WORKSPACE, enabledModules: [] }]));
  await page.goto('/summary');
  await expect(figure(page, 'Egresos')).toBeVisible();
  await expect(page.getByText(/^Ahorrado es/)).toHaveCount(0);
});
