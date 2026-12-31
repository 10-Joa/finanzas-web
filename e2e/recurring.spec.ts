import { Page, expect, test } from '@playwright/test';
import { Answer, WORKSPACE, expectSound, ok, problem, signedIn } from './support';

const ACCOUNT = { type: 'SAVINGS', currency: 'PEN', openingBalance: 0, archived: false };
const NET = {
  id: 'net',
  name: 'Internet',
  type: 'EXPENSE',
  amount: 89.9,
  accountId: 'bank',
  categoryId: 'home',
  dayOfMonth: 15,
  startDate: '2026-12-01',
  endDate: '2027-06-30',
  isEstimated: false,
  active: true,
  nextRun: '2027-01-15',
};
const RULES = [
  NET,
  { ...NET, id: 'rent', name: 'Alquiler', amount: 900, dayOfMonth: 1, isEstimated: true },
  { ...NET, id: 'gym', name: 'Gym', amount: 100, active: false, nextRun: undefined },
  { ...NET, id: 'old', name: 'Curso', amount: 50, nextRun: undefined },
  { ...NET, id: 'pay', name: 'Sueldo', type: 'INCOME', amount: 4000, categoryId: 'salary' },
];
const DATA: Record<string, Answer> = {
  'GET /accounts': ok([
    { ...ACCOUNT, id: 'bank', name: 'Banco' },
    { ...ACCOUNT, id: 'usd', name: 'Ahorros', currency: 'USD' },
  ]),
  'GET /categories': ok([
    { id: 'home', name: 'Casa', kind: 'EXPENSE', archived: false },
    { id: 'salary', name: 'Sueldo fijo', kind: 'INCOME', archived: false },
  ]),
  'GET /recurring-rules': ok(RULES),
};
const row = (page: Page, name: string) => page.getByRole('listitem').filter({ hasText: name });

test.beforeEach(({ page }) => page.clock.setFixedTime(new Date('2026-12-24T15:00:00Z')));

test('lista los fijos con su próxima fecha y lo que queda después de ellos', async ({ page }) => {
  await signedIn(page, DATA);
  await page.goto('/recurring');
  // En pausa y terminado no cuentan: 900 + 89.90
  await expect(page.getByText('Gastos fijos del mes').locator('..')).toContainText('989.90');
  await expect(page.getByText('Te queda después de lo fijo').locator('..')).toContainText(
    '3,010.10',
  );
  await expect(row(page, 'Internet')).toContainText('se anota solo');
  await expect(row(page, 'Alquiler')).toContainText('queda pendiente');
  await expect(row(page, 'Gym')).toContainText('En pausa');
  await expect(row(page, 'Curso')).toContainText('Terminado');
  await expectSound(page);
});

test('un semanal cuenta las semanas que trae el mes, y se crea con su día', async ({ page }) => {
  const sent: unknown[] = [];
  const market = {
    ...{ ...NET, id: 'market', name: 'Mercado', amount: 400, endDate: undefined },
    ...{ dayOfMonth: undefined, dayOfWeek: 'THURSDAY', nextRun: '2026-12-31' },
  };
  await signedIn(page, {
    ...DATA,
    'GET /recurring-rules': ok([NET, market]),
    'POST /recurring-rules': (route) => {
      sent.push(route.request().postDataJSON());
      return ok({ ...market, id: 'bus', dayOfWeek: 'MONDAY', nextRun: '2026-12-28' }, 201)(route);
    },
  });
  await page.goto('/recurring');
  // Diciembre de 2026 trae cinco jueves: 5 × 400 + 89.90
  await expect(page.getByText('Gastos fijos del mes').locator('..')).toContainText('2,089.90');
  await expect(row(page, 'Mercado')).toContainText('Cada semana, el jueves');
  await expect(row(page, 'Mercado')).toContainText('5 veces en diciembre 2026: 2,000.00');
  await page.getByRole('button', { name: '+ Nuevo fijo' }).click();
  const dialog = page.getByRole('dialog', { name: 'Nuevo fijo' });
  await dialog.getByRole('radio', { name: 'Cada semana' }).check();
  await expect(dialog.getByLabel('Día del mes')).toHaveCount(0);
  await dialog.getByLabel('Nombre', { exact: true }).fill('Pasajes');
  await dialog.getByLabel(/^Monto/).fill('50');
  await expect(dialog.getByLabel('Día de la semana')).toHaveValue('THURSDAY');
  await dialog.getByLabel('Día de la semana').selectOption('Lunes');
  await dialog.getByLabel('Categoría', { exact: true }).selectOption('Casa');
  await expectSound(page);
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByText('Guardado. El próximo es el 28 dic 2026.')).toBeVisible();
  expect(sent).toEqual([
    {
      ...{ type: 'EXPENSE', name: 'Pasajes', amount: 50, accountId: 'bank', categoryId: 'home' },
      ...{ dayOfWeek: 'MONDAY', isEstimated: true, startDate: '2026-12-24', active: true },
    },
  ]);
});

test('el egreso va en rojo y el ingreso en verde, en un fijo igual que en un movimiento', async ({
  page,
}) => {
  await signedIn(page, DATA);
  const expectColors = async () => {
    for (const [type, chosen, amount] of [
      ['Ingreso', 'rgb(15, 123, 95)', 'rgb(11, 122, 90)'],
      ['Egreso', 'rgb(185, 60, 11)', 'rgb(185, 60, 11)'],
    ]) {
      const option = page.getByRole('radio', { name: type, exact: true });
      await option.check();
      await expect(option.locator('+ span')).toHaveCSS('background-color', chosen);
      await expect(page.getByLabel(/^Monto/)).toHaveCSS('color', amount);
    }
  };
  await page.goto('/recurring');
  await page.getByRole('button', { name: '+ Nuevo fijo' }).click();
  await expectColors();
  await page.goto('/transactions/new');
  await expectColors();
});

test('sin nada pendiente este mes enseña el siguiente, y se puede cambiar', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-30T15:00:00Z'));
  const bread = {
    ...{ ...NET, id: 'bread', name: 'Pan', amount: 100, startDate: '2026-12-30' },
    ...{ endDate: undefined, dayOfMonth: undefined, dayOfWeek: 'SUNDAY', nextRun: '2027-01-03' },
  };
  await signedIn(page, { ...DATA, 'GET /recurring-rules': ok([bread]) });
  await page.goto('/recurring');
  const total = page.getByText('Gastos fijos del mes').locator('..');
  // Enero de 2027 trae cinco domingos: 3, 10, 17, 24 y 31
  await expect(page.getByRole('heading', { name: 'Enero 2027' })).toBeVisible();
  await expect(total).toContainText('500.00');
  await expect(row(page, 'Pan')).toContainText('5 veces en enero 2027: 500.00');
  await page.getByRole('link', { name: 'Mes siguiente' }).click();
  await expect(total).toContainText('400.00');
  await page.getByRole('link', { name: 'Hoy' }).click();
  await expect(page.getByRole('heading', { name: 'Diciembre 2026' })).toBeVisible();
  await expect(total).toContainText('S/ 0.00');
  await expect(row(page, 'Pan')).toContainText('ninguna vez en diciembre 2026');
});

test('crea uno con una categoría nueva', async ({ page }) => {
  const sent: unknown[] = [];
  await signedIn(page, {
    ...DATA,
    'GET /recurring-rules': ok([]),
    'POST /categories': ok({ id: 'light', name: 'Luz', kind: 'EXPENSE', archived: false }, 201),
    'POST /recurring-rules': (route) => {
      sent.push(route.request().postDataJSON());
      return ok({ ...NET, nextRun: '2026-12-24' }, 201)(route);
    },
  });
  await page.goto('/recurring');
  await page.getByRole('button', { name: '+ Nuevo fijo' }).click();
  const dialog = page.getByRole('dialog', { name: 'Nuevo fijo' });
  await dialog.getByLabel('Nombre', { exact: true }).fill('Luz');
  await dialog.getByLabel(/^Monto/).fill('80');
  await dialog.getByLabel('Día del mes').fill('31');
  await expect(dialog.getByText('En los meses más cortos será el último día.')).toBeVisible();
  await dialog.getByLabel('Categoría', { exact: true }).selectOption('+ Crear categoría…');
  await dialog.getByLabel('Nombre de la nueva categoría').fill('Luz');
  await expect(dialog.getByText('no cambia tus saldos hasta')).toBeVisible();
  await dialog.getByRole('radio', { name: 'Anotarlo solo' }).check();
  await expect(dialog.getByText('No comprueba si la cuenta tiene ese dinero')).toBeVisible();
  await dialog.getByLabel('Termina (opcional)').fill('2026-12-01');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog.getByText('No puede terminar antes de empezar.')).toBeVisible();
  expect(sent).toEqual([]);
  await dialog.getByLabel('Termina (opcional)').fill('');
  await expectSound(page);
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByText('Ya sale en el Resumen y en Semana.')).toBeVisible();
  expect(sent).toEqual([
    {
      type: 'EXPENSE',
      name: 'Luz',
      amount: 80,
      accountId: 'bank',
      categoryId: 'light',
      dayOfMonth: 31,
      isEstimated: false,
      startDate: '2026-12-24',
      active: true,
    },
  ]);
});

test('una categoría de egreso no se queda en un ingreso, y avisa si falta el tipo de cambio', async ({
  page,
}) => {
  await signedIn(page, DATA);
  await page.goto('/recurring');
  await page.getByRole('button', { name: '+ Nuevo fijo' }).click();
  const category = page.getByLabel('Categoría', { exact: true });
  await category.selectOption('Casa');
  await page.getByRole('radio', { name: 'Ingreso' }).check();
  await expect(category).toHaveValue('');
  await expect(category.getByRole('option', { name: 'Sueldo fijo' })).toHaveCount(1);
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByText('Elige una categoría.')).toBeVisible();
  await expect(page.getByText(/Falta el tipo de cambio/)).toHaveCount(0);
  await page.getByLabel('Cuenta', { exact: true }).selectOption('usd');
  await expect(page.getByText(/Falta el tipo de cambio de USD a PEN/)).toBeVisible();
});

test('pausar y editar conservan lo demás; eliminar pregunta', async ({ page }) => {
  const sent: unknown[] = [];
  let deleted = 0;
  await signedIn(page, {
    ...DATA,
    'PUT /recurring-rules/net': (route) => {
      sent.push(route.request().postDataJSON());
      return ok(NET)(route);
    },
    'DELETE /recurring-rules/net': (route) => {
      deleted++;
      return ok()(route);
    },
  });
  await page.goto('/recurring');
  // Sin `id` ni `nextRun`: los pone el servidor
  const body = Object.fromEntries(
    Object.entries(NET).filter(([key]) => key !== 'id' && key !== 'nextRun'),
  );
  await page.getByRole('button', { name: 'Pausar Internet' }).click();
  await expect(page.getByText('En pausa: no se anotará hasta que lo reactives.')).toBeVisible();
  expect(sent).toEqual([{ ...body, active: false }]);

  await page.getByRole('button', { name: 'Editar Internet' }).click();
  await page.getByLabel(/^Monto/).fill('95');
  await expectSound(page);
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(page.getByText('El próximo es el 15 ene 2027')).toBeVisible();
  expect(sent.at(-1)).toEqual({ ...body, amount: 95 });

  await page.getByRole('button', { name: 'Eliminar Internet' }).click();
  expect(deleted).toBe(0);
  const dialog = page.getByRole('dialog', { name: '¿Eliminar este fijo?' });
  await expect(dialog).toContainText('Lo que ya se anotó se conserva');
  await dialog.getByRole('button', { name: 'Eliminar' }).click();
  await expect(page.getByText('Eliminado.', { exact: true })).toBeVisible();
  expect(deleted).toBe(1);
});

const SALARY = {
  ...{ ...NET, id: 'pay', name: 'Sueldo', type: 'INCOME', amount: 4000, categoryId: 'salary' },
  ...{ dayOfMonth: 20, endDate: undefined, isEstimated: true, nextRun: '2027-01-20' },
};
const RECEIVED = {
  ...{ id: 't', type: 'INCOME', amount: 4000, currency: 'PEN', accountId: 'bank' },
  ...{ categoryId: 'salary', date: '2026-12-20', note: 'Sueldo', status: 'POSTED' },
  ...{ createdAt: '2026-12-20T15:00:00Z', createdBy: 'p-1', version: 1 },
};
const WITH_SALARY: Record<string, Answer> = {
  ...DATA,
  'GET /accounts': ok([
    { ...ACCOUNT, id: 'bank', name: 'Banco' },
    { ...ACCOUNT, id: 'other', name: 'Otro banco' },
  ]),
  'GET /recurring-rules': ok([SALARY]),
  'PUT /recurring-rules/pay': (route) =>
    ok({ ...SALARY, ...(route.request().postDataJSON() as object) })(route),
};
const changeAccount = async (page: Page) => {
  await page.goto('/recurring');
  await page.getByRole('button', { name: 'Editar Sueldo' }).click();
  await page.getByLabel('Cuenta', { exact: true }).selectOption('other');
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
};

test('al cambiar la cuenta dice que el ya confirmado sigue en la anterior, y deja editarlo', async ({
  page,
}) => {
  const asked: URLSearchParams[] = [];
  await signedIn(page, {
    ...WITH_SALARY,
    'GET /transactions': (route) => {
      asked.push(new URL(route.request().url()).searchParams);
      return ok({ items: [RECEIVED] })(route);
    },
  });
  await changeAccount(page);
  const notice = page.getByRole('dialog', { name: 'Fijo guardado' });
  await expect(notice).toContainText('el próximo es el 20 ene 2027');
  await expect(notice).toContainText('«Sueldo» del 20 dic 2026 ya está confirmado');
  await expect(notice).toContainText('4,000.00 en Banco');
  expect(Object.fromEntries(asked[0])).toEqual({
    ...{ from: '2026-11-23', to: '2026-12-24', type: 'INCOME', categoryId: 'salary' },
    ...{ status: 'POSTED', limit: '200' },
  });
  await expectSound(page);
  await notice.getByRole('button', { name: 'Dejarlo así' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await changeAccount(page);
  await notice.getByRole('button', { name: 'Editar ese movimiento' }).click();
  const form = page.getByRole('dialog', { name: 'Editar movimiento' });
  await expect(form.getByLabel(/^Monto/)).toHaveValue(/4,?000/);
  await expect(form.getByLabel('Cuenta', { exact: true })).toHaveValue('bank');
  await expect(form.locator(':focus')).toHaveCount(1);
  await expect(page.getByRole('dialog')).toHaveCount(1);
});

for (const [why, answer] of [
  ['no hay ninguno confirmado', ok({ items: [] })],
  ['el confirmado ya está en la nueva', ok({ items: [{ ...RECEIVED, accountId: 'other' }] })],
  ['no se pudo consultar', problem(500, 'INTERNAL_ERROR', 'Falló')],
] as const) {
  test(`al cambiar la cuenta no pregunta nada si ${why}`, async ({ page }) => {
    await signedIn(page, { ...WITH_SALARY, 'GET /transactions': answer });
    await changeAccount(page);
    await expect(page.getByText('Guardado. El próximo es el 20 ene 2027.')).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });
}

test('quien solo mira ve la lista sin acciones', async ({ page }) => {
  await signedIn(page, { ...DATA, 'GET /workspaces': ok([{ ...WORKSPACE, role: 'VIEWER' }]) });
  await page.goto('/recurring');
  await expect(row(page, 'Internet')).toBeVisible();
  await expect(page.getByRole('button', { name: /Editar|Pausar|Eliminar|Nuevo fijo/ })).toHaveCount(
    0,
  );
});

test('un fijo se ve en su día antes de que llegue, en Semana y en el Resumen', async ({ page }) => {
  const salary = {
    ...NET,
    id: 'pay',
    name: 'Sueldo',
    type: 'INCOME',
    amount: 4000,
    dayOfMonth: 28,
  };
  await signedIn(page, {
    ...DATA,
    'GET /recurring-rules': ok([{ ...salary, categoryId: 'salary', nextRun: '2026-12-28' }]),
    'GET /reports/weekly': ok({
      weeks: [],
      days: ['2026-12-28', '2026-12-29'].map((date) => ({ date, transactions: [] })),
    }),
  });
  await page.goto('/week?date=2026-12-28');
  const day = page.getByRole('region', { name: /28/ });
  await expect(day).toContainText('Sueldo');
  await expect(day).toContainText('+4,000.00');
  await expect(day.getByText('Fijo', { exact: true })).toBeVisible();
  await expect(day).not.toContainText('Se anota en un minuto');
  await expect(page.getByRole('region', { name: /29/ })).toContainText('Sin movimientos');
  await expect(page.getByText('Fijo:')).toBeVisible();
  await expectSound(page);

  await page.goto('/summary');
  const fixed = page.getByRole('region', { name: 'Fijos que vienen' });
  await expect(fixed).toContainText('Sueldo');
  await expectSound(page);
  await page.goto('/summary?month=2027-02');
  await expect(fixed.getByRole('listitem')).toHaveCount(1);
  await expect(fixed).toContainText('28 feb');
});

test('el de hoy se ve al momento y pasa solo a Pendientes', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-24T15:00:00Z') });
  let written = false;
  const salary = { ...NET, name: 'Sueldo', type: 'INCOME', amount: 4000, categoryId: 'salary' };
  const move = {
    ...{ id: 't', type: 'INCOME', amount: 4000, currency: 'PEN', accountId: 'bank' },
    ...{ categoryId: 'salary', date: '2026-12-24', note: 'Sueldo', status: 'PLANNED' },
    ...{ createdAt: '2026-12-24T15:00:00Z', createdBy: 'p-1', version: 0 },
  };
  await signedIn(page, {
    ...DATA,
    'GET /recurring-rules': (route) =>
      ok([{ ...salary, nextRun: written ? '2027-01-24' : '2026-12-24' }])(route),
    'GET /transactions': (route) =>
      ok({ items: written && route.request().url().includes('PLANNED') ? [move] : [] })(route),
  });
  await page.goto('/summary');
  const fixed = page.getByRole('region', { name: 'Fijos que vienen' });
  await expect(fixed).toContainText('Se anota en un minuto');
  written = true;
  await page.clock.runFor(10_000);
  await expect(page.getByRole('button', { name: /Sueldo.*Toca para confirmar/ })).toBeVisible();
  await expect(fixed).toHaveCount(0);
});

test('un fijo que se adelanta se marca antes de su día y no vuelve a salir ese mes', async ({
  page,
}) => {
  let early = false;
  const sent: unknown[] = [];
  const salary = {
    ...NET,
    id: 'pay',
    name: 'Sueldo',
    type: 'INCOME',
    amount: 4000,
    dayOfMonth: 28,
  };
  await signedIn(page, {
    ...DATA,
    'GET /recurring-rules': (route) =>
      ok([
        { ...salary, categoryId: 'salary', nextRun: early ? '2027-01-28' : '2026-12-28' },
        { ...NET, nextRun: '2026-12-24' },
      ])(route),
    'GET /reports/weekly': (route) =>
      ok({
        weeks: [],
        days: ['2026-12-28', '2027-01-28'].map((date) => ({ date, transactions: [] })),
      })(route),
    'POST /recurring-rules/pay/register': (route) => {
      sent.push(route.request().postDataJSON());
      early = true;
      return ok({ ...salary, nextRun: '2027-01-28' })(route);
    },
  });
  // Solo la próxima vez: enero todavía no
  const mark = page.getByRole('button', { name: /Sueldo.*Toca si ya lo recibiste/ });
  await page.goto('/week?date=2027-01-28');
  await expect(page.getByText('Sueldo', { exact: true })).toBeVisible();
  await expect(mark).toHaveCount(0);
  await page.goto('/summary');
  await expect(mark).toHaveCount(1);
  // El de hoy lo está anotando el servidor: tampoco
  await expect(page.getByRole('button', { name: /Internet.*Toca si ya lo pagaste/ })).toHaveCount(
    0,
  );

  await page.goto('/recurring');
  const confirm = page.getByRole('button', { name: 'Confirmar Sueldo, 28 dic' });
  await expect(confirm).toBeVisible();
  await expectSound(page);
  await page.goto('/week?date=2026-12-28');
  await mark.click();
  const dialog = page.getByRole('dialog', { name: 'Marcar como recibido' });
  await expect(dialog).toContainText('previsto para el 28 dic');
  await expect(dialog).toContainText('el del 28 dic ya no volverá a salir');
  await expect(dialog.getByLabel('Día en que lo recibiste')).toHaveValue('2026-12-24');
  await expectSound(page);
  await dialog.getByLabel(/^Monto/).fill('4100');
  await dialog.getByLabel('Día en que lo recibiste').fill('2026-12-23');
  await dialog.getByRole('button', { name: 'Marcar como recibido' }).click();
  await expect(page.getByText('Marcado como recibido.')).toBeVisible();
  expect(sent).toEqual([
    { dueDate: '2026-12-28', date: '2026-12-23', amount: 4100, accountId: 'bank' },
  ]);
  await expect(page.getByText('Sueldo', { exact: true })).toHaveCount(0);
  await page.goto('/recurring');
  await expect(page.getByText('Próximo: 28 ene')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Confirmar Sueldo/ })).toHaveCount(0);
});

test('si ya estaba anotado, lo dice y vuelve a pedir la lista', async ({ page }) => {
  await signedIn(page, {
    ...DATA,
    'GET /recurring-rules': ok([{ ...NET, nextRun: '2026-12-28' }]),
    'GET /accounts/balances': ok([{ accountId: 'bank', balance: 500 }]),
    'POST /recurring-rules/net/register': problem(409, 'OCCURRENCE_NOT_PENDING', 'Ya se registró'),
  });
  await page.goto('/summary');
  await page.getByRole('button', { name: /Internet.*Toca si ya lo pagaste/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Marcar como pagado' }).click();
  await expect(page.getByText('Ese fijo ya estaba anotado')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});
