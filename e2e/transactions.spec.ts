import { Page, expect, test } from '@playwright/test';
import { Answer, WORKSPACE, expectSound, ok, problem, signedIn } from './support';

const ACCOUNT = { type: 'SAVINGS', currency: 'PEN', openingBalance: 0, archived: false };
const ACCOUNTS = [
  { ...ACCOUNT, id: 'cash', name: 'Mi efectivo', type: 'CASH' },
  { ...ACCOUNT, id: 'bank', name: 'Interbank' },
  { ...ACCOUNT, id: 'usd', name: 'Dólares', currency: 'USD' },
  { ...ACCOUNT, id: 'visa', name: 'Visa', type: 'CREDIT_CARD' },
  { ...ACCOUNT, id: 'old', name: 'Vieja', archived: true },
];
const CATEGORIES = [
  { id: 'food', name: 'Comida', kind: 'EXPENSE', archived: false },
  { id: 'out', name: 'Restaurantes', kind: 'EXPENSE', parentId: 'food', archived: false },
  { id: 'gone', name: 'Antigua', kind: 'EXPENSE', archived: true },
  { id: 'pay', name: 'Sueldo', kind: 'INCOME', archived: false },
];
const NETFLIX = {
  id: 't-1',
  type: 'EXPENSE',
  amount: 12,
  currency: 'PEN',
  accountId: 'cash',
  categoryId: 'food',
  date: '2026-12-24',
  note: 'Netflix',
  status: 'POSTED',
  createdAt: '2026-12-24T10:00:00Z',
  createdBy: 'p-1',
  version: 0,
};
const DATA: Record<string, Answer> = {
  'GET /accounts': ok(ACCOUNTS),
  'GET /categories': ok(CATEGORIES),
  'POST /transactions': ok(NETFLIX, 201),
};
const listed = (...items: unknown[]): Answer => ok({ items });
/** El Resumen pide por estado; el aviso de repetido, por cuenta. */
const lists =
  ({ posted = [] as unknown[], planned = [] as unknown[], sameDay = [] as unknown[] }): Answer =>
  (route) => {
    const query = new URL(route.request().url()).searchParams;
    const items = query.has('accountId')
      ? sameDay
      : query.get('status') === 'PLANNED'
        ? planned
        : posted;
    return ok({ items })(route);
  };
const sent = (page: Page, method: string, path: string) =>
  page.waitForRequest(
    (request) =>
      request.method() === method && new URL(request.url()).pathname === `/api/v1${path}`,
  );
const save = (page: Page) => page.getByRole('button', { name: 'Guardar', exact: true });
const amount = (page: Page) => page.getByLabel('Monto', { exact: true });

test.beforeEach(({ page }) => page.clock.setFixedTime(new Date('2026-12-24T15:00:00Z')));

/** Abre el formulario como lo haría la persona en cada tamaño. */
async function openForm(page: Page, answers: Record<string, Answer> = {}): Promise<void> {
  await signedIn(page, { ...DATA, ...answers });
  await page.goto('/summary');
  if (test.info().project.name.startsWith('movil')) {
    await page.getByRole('link', { name: 'Nuevo movimiento' }).click();
  } else {
    await page.getByRole('button', { name: '+ Nuevo movimiento' }).click();
  }
  await expect(amount(page)).toBeFocused();
}
async function pickCategory(page: Page, name: string): Promise<void> {
  if (test.info().project.name.startsWith('movil')) {
    await page.getByRole('radio', { name, exact: true }).check();
  } else {
    await page.getByLabel('Categoría').selectOption(name);
  }
}

test('registrar un egreso', async ({ page }) => {
  await openForm(page);
  await expectSound(page);
  await save(page).click();
  await expect(page.getByText('Escribe el monto.')).toBeVisible();
  await expect(page.getByText('Elige una categoría.')).toBeVisible();
  await expectSound(page);

  await amount(page).fill('1,012.50');
  await pickCategory(page, 'Comida · Restaurantes');
  await page.getByLabel('Nota (opcional)').fill(' Almuerzo ');
  await expect(page.getByText('Vieja')).toHaveCount(0);
  await expect(page.getByText('Antigua')).toHaveCount(0);
  const request = sent(page, 'POST', '/transactions');
  await save(page).click();
  const post = await request;
  expect(post.postDataJSON()).toEqual({
    type: 'EXPENSE',
    amount: 1012.5,
    accountId: 'cash',
    categoryId: 'out',
    date: '2026-12-24',
    note: 'Almuerzo',
    status: 'POSTED',
  });
  expect(post.headers()['idempotency-key']).toMatch(/^[\w-]{36}$/);
  await expect(page.getByText('Movimiento guardado.')).toBeVisible();
  await expect(page).toHaveURL('/summary');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('no deja gastar ni transferir lo que la cuenta no tiene', async ({ page }) => {
  const balance = (accountId: string, amount: number) => ({
    accountId,
    name: accountId,
    type: 'SAVINGS',
    currency: 'PEN',
    balance: amount,
  });
  // Sin respuesta para guardar hasta que alcanza: un intento antes haría fallar la prueba
  const { 'POST /transactions': stored, ...data } = DATA;
  await signedIn(page, {
    ...data,
    'GET /accounts/balances': ok([balance('cash', 0), balance('bank', 50), balance('visa', -10)]),
  });
  await page.goto('/transactions/new');
  await amount(page).fill('20');
  const food = page.getByRole('radio', { name: 'Comida', exact: true });
  // Con el dedo, como en el teléfono. Al salir del monto aparece su aviso y mueve la lista: con ratón, Safari pierde ese clic
  await (test.info().project.name.startsWith('movil') ? food.tap() : food.check());
  await expect(food).toBeChecked();
  await save(page).click();
  await expect(amount(page)).toBeFocused();
  await expect(amount(page)).toHaveAccessibleDescription(
    'En «Mi efectivo» tienes S/ 0.00: no alcanza. Anota antes un ingreso, o corrige su saldo inicial en Cuentas.',
  );
  await expectSound(page);
  const error = page.getByText(/no alcanza/);
  await page.getByRole('radio', { name: 'Ingreso' }).check();
  await expect(error).toHaveCount(0);
  await page.getByRole('radio', { name: 'Transferir' }).check();
  await expect(error).toBeVisible();
  await expect(page.getByText('no cuenta como gasto ni como ingreso')).toBeVisible();
  // Cada tipo explica para qué es al pasar el puntero
  for (const [name, help] of [
    ['Egreso', /^Dinero que sale/],
    ['Ingreso', /^Dinero que entra/],
    ['Transferir', /^Mueve dinero entre tus cuentas/],
  ] as const) {
    await expect(page.getByRole('radio', { name })).toHaveAttribute('title', help);
    // Y al tocarlo, que en el celular no hay puntero
    await page.getByRole('radio', { name }).check();
    await expect(page.locator('.notice', { hasText: help })).toBeVisible();
  }
  await expectSound(page);
  await page.getByRole('radio', { name: 'Egreso' }).check();
  await page.getByLabel('Cuenta', { exact: true }).selectOption('Visa');
  await expect(error).toHaveCount(0);
  await page.getByLabel('Cuenta', { exact: true }).selectOption('Interbank');
  await expect(error).toHaveCount(0);
  await page.getByRole('radio', { name: 'Comida', exact: true }).check();
  await page.route('**/api/v1/transactions', (route) =>
    route.request().method() === 'POST' ? stored(route) : route.fallback(),
  );
  await save(page).click();
  await expect(page.getByText('Movimiento guardado.')).toBeVisible();
});

test('si falla la red, reintentar lleva la misma clave y no pregunta por repetidos', async ({
  page,
}) => {
  const keys: string[] = [];
  let checks = 0;
  await openForm(page, {
    'GET /transactions': (route) => {
      const check = new URL(route.request().url()).searchParams.has('accountId');
      if (check) checks++;
      // La primera petición sí llegó: desde entonces el servidor ya lo tiene
      return listed(...(check && keys.length > 0 ? [NETFLIX] : []))(route);
    },
    'POST /transactions': (route) => {
      keys.push(route.request().headers()['idempotency-key']);
      return keys.length === 1 ? route.abort() : ok(NETFLIX, 201)(route);
    },
  });
  await amount(page).fill('12');
  await pickCategory(page, 'Comida');
  await save(page).click();
  await expect(page.getByText('No se pudo conectar con el servidor')).toBeVisible();
  await expect(amount(page)).toHaveValue('12');
  await save(page).click();
  await expect(page.getByText('Movimiento guardado.')).toBeVisible();
  expect(keys).toHaveLength(2);
  expect(keys[1]).toBe(keys[0]);
  expect(checks).toBe(1);
});

test('avisa si parece repetido y deja guardarlo', async ({ page }) => {
  let posts = 0;
  await openForm(page, {
    'GET /transactions': lists({ sameDay: [NETFLIX] }),
    'POST /transactions': (route) => {
      posts++;
      return ok(NETFLIX, 201)(route);
    },
  });
  await amount(page).fill('12');
  await pickCategory(page, 'Comida');
  await save(page).click();
  const notice = page.getByText(
    'Ya anotaste un egreso de S/ 12.00 el 24 dic en esa cuenta: «Netflix».',
  );
  await expect(notice).toBeVisible();
  await expectSound(page);
  expect(posts).toBe(0);
  // Con otro monto ya no lo es
  await amount(page).fill('13');
  await expect(notice).toHaveCount(0);
  await amount(page).fill('12');
  await page.getByRole('button', { name: 'Guardar de todos modos' }).click();
  await expect(page.getByText('Movimiento guardado.')).toBeVisible();
  expect(posts).toBe(1);
});

test('una fecha futura solo se guarda como pendiente', async ({ page }) => {
  await openForm(page);
  await amount(page).fill('41.30');
  await pickCategory(page, 'Comida');
  await page.getByLabel('Fecha').fill('2026-12-25');
  await save(page).click();
  await expect(page.getByText('Ese día aún no llega.')).toBeVisible();
  await page.getByLabel('Pendiente (aún no pagado)').check();
  await expect(page.getByText('Ese día aún no llega.')).toHaveCount(0);
  const request = sent(page, 'POST', '/transactions');
  await save(page).click();
  expect((await request).postDataJSON()).toMatchObject({ date: '2026-12-25', status: 'PLANNED' });
});

test('en otra moneda propone el último tipo de cambio y recuerda el que se escribe', async ({
  page,
}) => {
  await openForm(page, {
    'GET /exchange-rates': ok([
      {
        id: 'r',
        fromCurrency: 'USD',
        toCurrency: 'PEN',
        rate: 3.74,
        date: '2026-12-01',
        source: 'MANUAL',
      },
    ]),
    'PUT /exchange-rates': problem(500, 'INTERNAL_ERROR', 'Falló'),
  });
  await amount(page).fill('12');
  await page.getByLabel('Cuenta', { exact: true }).selectOption('Dólares (USD)');
  const rate = page.getByLabel('Tipo de cambio: PEN por 1 USD');
  await expect(rate).toHaveValue('3.74');
  await expect(page.getByText('Equivale a S/ 44.88')).toBeVisible();
  await expectSound(page);
  await page.getByLabel('Fecha').fill('2026-11-15');
  await expect(rate).toHaveValue('');
  await page.getByLabel('Fecha').fill('2026-12-24');
  await rate.fill('3.80');
  await page.getByLabel('Fecha').fill('2026-12-23');
  await expect(rate).toHaveValue('3.80');
  await pickCategory(page, 'Comida');
  const movement = sent(page, 'POST', '/transactions');
  const remembered = sent(page, 'PUT', '/exchange-rates');
  await save(page).click();
  expect((await movement).postDataJSON()).toMatchObject({ accountId: 'usd', exchangeRate: 3.8 });
  expect((await remembered).postDataJSON()).toEqual({
    fromCurrency: 'USD',
    toCurrency: 'PEN',
    rate: 3.8,
    date: '2026-12-23',
  });
  // No poder recordarlo no es un fallo del movimiento
  await expect(page.getByText('Movimiento guardado.')).toBeVisible();
});

test('con una tarjeta en otra moneda avisa de que el tipo de cambio es aproximado', async ({
  page,
}) => {
  await openForm(page, {
    'GET /accounts': ok([
      { ...ACCOUNT, id: 'usd', name: 'Dólares', currency: 'USD' },
      { ...ACCOUNT, id: 'gold', name: 'Visa Oro', type: 'CREDIT_CARD', currency: 'USD' },
    ]),
  });
  const approximate = page.getByText('Es aproximado: el banco usará el suyo al cobrarte.');
  const account = page.getByLabel('Cuenta', { exact: true });
  await account.selectOption('Dólares (USD)');
  await expect(page.getByLabel(/Tipo de cambio/)).toBeVisible();
  await expect(approximate).toHaveCount(0);
  await account.selectOption('Visa Oro (USD)');
  await expect(approximate).toBeVisible();
  await expectSound(page);
});

test('transferir: ni a la misma cuenta ni sin decir cuánto entra', async ({ page }) => {
  await openForm(page, { 'PUT /exchange-rates': ok({}) });
  await page.getByRole('radio', { name: 'Transferir' }).check();
  await expect(page.getByText('Categoría')).toHaveCount(0);
  await amount(page).fill('100');
  await page.getByLabel('Desde').selectOption('Dólares (USD)');
  await page.getByLabel('Hacia').selectOption('Dólares (USD)');
  await save(page).click();
  await expect(page.getByText('Elige una cuenta distinta de la de origen.')).toBeVisible();
  await page.getByLabel('Hacia').selectOption('Interbank');
  await expect(page.getByLabel(/Tipo de cambio/)).toHaveCount(0);
  await save(page).click();
  await expect(page.getByText('Escribe el monto.')).toBeVisible();
  await page.getByLabel('Monto que entra').fill('374.50');
  await expect(page.getByText('Tipo de cambio: 3.745 PEN por 1 USD.')).toBeVisible();
  await expectSound(page);
  const request = sent(page, 'POST', '/transactions');
  await save(page).click();
  expect((await request).postDataJSON()).toEqual({
    type: 'TRANSFER',
    amount: 100,
    accountId: 'usd',
    toAccountId: 'bank',
    toAmount: 374.5,
    exchangeRate: 3.745,
    date: '2026-12-24',
    status: 'POSTED',
  });
});

test('cambiar de egreso a ingreso cambia las categorías', async ({ page }) => {
  await openForm(page);
  await amount(page).fill('10');
  await pickCategory(page, 'Comida');
  await page.getByRole('radio', { name: 'Ingreso' }).check();
  await save(page).click();
  await expect(page.getByText('Elige una categoría.')).toBeVisible();
  await pickCategory(page, 'Sueldo');
  const request = sent(page, 'POST', '/transactions');
  await save(page).click();
  expect((await request).postDataJSON()).toMatchObject({ type: 'INCOME', categoryId: 'pay' });
});

test.describe('crear la categoría al registrar', () => {
  const start = async (page: Page, name: string) => {
    await amount(page).fill('80');
    if (test.info().project.name.startsWith('movil')) {
      await page.getByRole('radio', { name: '+ Crear' }).check();
    } else {
      await page.getByLabel('Categoría', { exact: true }).selectOption('+ Crear categoría…');
    }
    await page.getByLabel('Nombre de la nueva categoría').fill(name);
  };

  test('si después falla el movimiento, no se crea dos veces', async ({ page }) => {
    let created = 0;
    let posts = 0;
    await openForm(page, {
      'POST /categories': (route) => {
        created++;
        expect(route.request().postDataJSON()).toEqual({ name: 'Gym', kind: 'EXPENSE' });
        return ok({ id: 'gym', name: 'Gym', kind: 'EXPENSE', archived: false }, 201)(route);
      },
      'POST /transactions': (route) => (++posts === 1 ? route.abort() : ok(NETFLIX, 201)(route)),
    });
    await start(page, '  ');
    await save(page).click();
    await expect(page.getByText('Escribe el nombre de la categoría.')).toBeVisible();
    await expectSound(page);
    await page.getByLabel('Nombre de la nueva categoría').fill(' Gym ');
    await save(page).click();
    await expect(page.getByText('No se pudo conectar con el servidor')).toBeVisible();
    await expect(page.getByLabel('Nombre de la nueva categoría')).toHaveCount(0);
    const request = sent(page, 'POST', '/transactions');
    await save(page).click();
    expect((await request).postDataJSON()).toMatchObject({ categoryId: 'gym' });
    await expect(page.getByText('Movimiento guardado.')).toBeVisible();
    expect(created).toBe(1);
  });

  test('sin ninguna, pide la primera ahí mismo', async ({ page }) => {
    await openForm(page, {
      'GET /categories': ok([CATEGORIES[0]]),
      'POST /categories': ok({ id: 'pay', name: 'Sueldo', kind: 'INCOME', archived: false }, 201),
    });
    const name = page.getByLabel('Nombre de la nueva categoría');
    await expect(name).toHaveCount(0);
    await amount(page).fill('80');
    await page.getByRole('radio', { name: 'Ingreso' }).check();
    await expect(page.getByText('Aún no tienes categorías de ingresos.')).toBeVisible();
    await expectSound(page);
    // De vuelta a egresos sí hay: se elige de la lista
    await page.getByRole('radio', { name: 'Egreso' }).check();
    await expect(name).toHaveCount(0);
    await page.getByRole('radio', { name: 'Ingreso' }).check();
    await save(page).click();
    await expect(page.getByText('Escribe el nombre de la categoría.')).toBeVisible();
    await name.fill('Sueldo');
    const category = sent(page, 'POST', '/categories');
    const movement = sent(page, 'POST', '/transactions');
    await save(page).click();
    expect((await category).postDataJSON()).toEqual({ name: 'Sueldo', kind: 'INCOME' });
    expect((await movement).postDataJSON()).toMatchObject({ type: 'INCOME', categoryId: 'pay' });
  });

  test('si ya existe, usa esa; si estaba archivada, la reactiva', async ({ page }) => {
    await openForm(page, {
      'POST /categories/gone/restore': ok({ ...CATEGORIES[2], archived: false }),
    });
    await start(page, 'comida');
    let request = sent(page, 'POST', '/transactions');
    await save(page).click();
    expect((await request).postDataJSON()).toMatchObject({ categoryId: 'food' });
    await expect(page.getByText('Movimiento guardado.')).toBeVisible();

    await page.goto('/transactions/new');
    await amount(page).fill('80');
    await page.getByRole('radio', { name: '+ Crear' }).check();
    await page.getByLabel('Nombre de la nueva categoría').fill('ANTIGUA');
    request = sent(page, 'POST', '/transactions');
    await save(page).click();
    expect((await request).postDataJSON()).toMatchObject({ categoryId: 'gone' });
  });
});

test('elige entre los proyectos en curso', async ({ page }) => {
  await openForm(page, {
    'GET /projects': ok([
      { id: 'p-1', name: 'Casa', status: 'IN_PROGRESS' },
      { id: 'p-2', name: 'Boda', status: 'DONE' },
    ]),
  });
  const project = page.getByLabel('Proyecto (opcional)');
  await expect(project.locator('option')).toHaveText(['Ninguno', 'Casa']);
  await project.selectOption('Casa');
  await amount(page).fill('10');
  await pickCategory(page, 'Comida');
  const request = sent(page, 'POST', '/transactions');
  await save(page).click();
  expect((await request).postDataJSON()).toMatchObject({ projectId: 'p-1' });
});

test('sin cuentas lleva a crear una', async ({ page }) => {
  await signedIn(page, { 'GET /accounts': ok([]) });
  await page.goto('/transactions/new');
  await expect(page.getByRole('heading', { name: 'Primero crea una cuenta' })).toBeVisible();
  await page.getByRole('link', { name: 'Ir a Cuentas' }).click();
  await expect(page).toHaveURL('/accounts');
});

test.describe('lista y edición', () => {
  const USD = {
    ...NETFLIX,
    id: 't-2',
    amount: 100,
    currency: 'USD',
    accountId: 'usd',
    exchangeRate: 3.5,
    amountBase: 350,
    categoryId: 'gone',
    note: undefined,
    projectId: 'p-1',
    projectItemId: 'i-1',
  };
  const MOVE = {
    ...NETFLIX,
    id: 't-3',
    type: 'TRANSFER',
    categoryId: undefined,
    note: undefined,
    toAccountId: 'visa',
    amount: 50,
  };
  const later = { ...NETFLIX, id: 'n-2', note: 'Luz', status: 'PLANNED', date: '2026-12-30' };
  const sooner = { ...later, id: 'n-1', note: 'Agua', date: '2026-12-26' };
  const LISTS = {
    ...DATA,
    'GET /transactions': lists({ posted: [NETFLIX, USD, MOVE], planned: [later, sooner] }),
    'GET /projects': ok([{ id: 'p-1', name: 'Casa', status: 'DONE' }]),
  };

  test('muestra los últimos y los pendientes', async ({ page }) => {
    await signedIn(page, LISTS);
    await page.goto('/summary');
    const latest = page.getByRole('region', { name: 'Últimos movimientos' }).getByRole('listitem');
    await expect(latest.nth(0)).toContainText('24 dic · Mi efectivo · Comida');
    await expect(latest.nth(0)).toContainText('−12.00');
    await expect(latest.nth(1)).toContainText('Antigua');
    await expect(latest.nth(1)).toContainText('Casa');
    await expect(latest.nth(1)).toContainText('100.00');
    await expect(latest.nth(2)).toContainText('Mi efectivo → Visa');
    // Pagar la tarjeta es el egreso: la compra no se contó
    await expect(latest.nth(2)).toContainText('Pago de tarjeta');
    await expect(latest.nth(2).locator('strong')).toHaveText('−50.00');
    const pending = page.getByRole('region', { name: 'Pendientes' }).getByRole('listitem');
    await expect(pending.nth(0)).toContainText('Agua');
    await expect(pending.nth(1)).toContainText('Luz');
    await expectSound(page);
  });

  test('quien solo consulta los ve, sin poder tocarlos', async ({ page }) => {
    await signedIn(page, { ...LISTS, 'GET /workspaces': ok([{ ...WORKSPACE, role: 'VIEWER' }]) });
    await page.goto('/summary');
    await expect(page.getByText('Netflix')).toBeVisible();
    await expect(page.getByRole('button', { name: /Editar|Nuevo movimiento/ })).toHaveCount(0);
  });

  test('editar conserva lo que no se ve y su tipo de cambio', async ({ page }) => {
    await signedIn(page, {
      ...LISTS,
      'GET /exchange-rates': ok([
        {
          id: 'r',
          fromCurrency: 'USD',
          toCurrency: 'PEN',
          rate: 3.9,
          date: '2026-12-01',
          source: 'MANUAL',
        },
      ]),
      'PUT /transactions/t-2': ok(USD),
    });
    await page.goto('/summary');
    await page.getByRole('button', { name: /^Editar Antigua/ }).click();
    await expect(page.getByLabel('Tipo de cambio: PEN por 1 USD')).toHaveValue('3.5');
    await expect(page.getByLabel('Categoría')).toHaveValue('gone');
    await expect(page.getByLabel('Proyecto (opcional)')).toHaveValue('p-1');
    await expectSound(page);
    await page.getByLabel('Nota (opcional)').fill('Hotel');
    const request = sent(page, 'PUT', '/transactions/t-2');
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    expect((await request).postDataJSON()).toEqual({
      type: 'EXPENSE',
      amount: 100,
      accountId: 'usd',
      categoryId: 'gone',
      date: '2026-12-24',
      note: 'Hotel',
      exchangeRate: 3.5,
      projectId: 'p-1',
      projectItemId: 'i-1',
      status: 'POSTED',
      version: 0,
    });
    await expect(page.getByText('Cambios guardados.')).toBeVisible();
  });

  test('si otra persona lo cambió mientras tanto, no se borra su cambio', async ({ page }) => {
    let mine = false;
    const versions: unknown[] = [];
    const theirs = { ...NETFLIX, amount: 1000, version: 1 };
    await signedIn(page, {
      ...LISTS,
      'GET /transactions/t-1': ok(theirs),
      'PUT /transactions/t-1': (route) => {
        versions.push((route.request().postDataJSON() as { version: number }).version);
        return mine
          ? ok(theirs)(route)
          : problem(
              409,
              'TRANSACTION_CHANGED',
              'El movimiento cambió mientras lo editabas.',
            )(route);
      },
    });
    await page.goto('/summary');
    await page.getByRole('button', { name: /^Editar Netflix/ }).click();
    await page.getByLabel('Nota (opcional)').fill('Mi nota');
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    await expect(page.getByText('El movimiento cambió mientras lo editabas.')).toBeVisible();
    await expectSound(page);
    await page.getByRole('button', { name: 'Ver cómo quedó' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(1);
    await expect(amount(page)).toHaveValue('1,000.00');
    mine = true;
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    await expect(page.getByText('Cambios guardados.')).toBeVisible();
    expect(versions).toEqual([0, 1]);
  });

  test('si se cortó la red pero el cambio había llegado, al repetirlo no culpa a nadie', async ({
    page,
  }) => {
    let tries = 0;
    await signedIn(page, {
      ...LISTS,
      'GET /transactions/t-1': ok({ ...NETFLIX, note: 'Mi nota', version: 1 }),
      'PUT /transactions/t-1': (route) =>
        ++tries === 1
          ? route.abort()
          : problem(
              409,
              'TRANSACTION_CHANGED',
              'El movimiento cambió mientras lo editabas.',
            )(route),
    });
    await page.goto('/summary');
    await page.getByRole('button', { name: /^Editar Netflix/ }).click();
    await page.getByLabel('Nota (opcional)').fill('Mi nota');
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    await expect(page.getByText('No se pudo conectar con el servidor.')).toBeVisible();
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    await expect(page.getByText('Cambios guardados.')).toBeVisible();
  });

  test('eliminar se puede deshacer', async ({ page }) => {
    let deleted = false;
    await signedIn(page, {
      ...DATA,
      'GET /transactions': (route) => lists({ posted: deleted ? [MOVE] : [NETFLIX, MOVE] })(route),
      'DELETE /transactions/t-1': (route) => {
        deleted = true;
        return ok()(route);
      },
      'POST /transactions/t-1/restore': (route) => {
        deleted = false;
        return ok(NETFLIX)(route);
      },
    });
    await page.goto('/summary');
    await page.getByRole('button', { name: /^Editar Netflix/ }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Eliminar' }).click();
    const confirm = page.getByRole('dialog', { name: '¿Eliminar este movimiento?' });
    await expect(confirm).toContainText('«Netflix», S/ 12.00, del 24 dic.');
    await expectSound(page);
    await confirm.getByRole('button', { name: 'Cancelar' }).click();
    // Dice que no: sigue el formulario abierto y no se borró nada
    await expect(confirm).toHaveCount(0);
    await expect(page.getByRole('dialog')).toHaveCount(1);
    expect(deleted).toBe(false);
    await page.getByRole('dialog').getByRole('button', { name: 'Eliminar' }).click();
    await confirm.getByRole('button', { name: 'Eliminar' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByText('Movimiento eliminado.')).toBeVisible();
    await expect(page.getByText('Netflix')).toHaveCount(0);
    await expectSound(page);
    await page.getByRole('button', { name: 'Deshacer' }).click();
    await expect(page.getByText('Movimiento recuperado.')).toBeVisible();
    await expect(page.getByText('Netflix')).toBeVisible();
  });

  test('si no se puede eliminar o recuperar, dice por qué', async ({ page }) => {
    await signedIn(page, {
      ...LISTS,
      'DELETE /transactions/t-1': problem(409, 'TRANSACTION_IN_USE', 'Es la compra de un plan'),
      'POST /transactions/t-1/restore': problem(409, 'TRANSACTION_NOT_RESTORABLE', 'Es una cuota'),
    });
    await page.goto('/summary');
    await page.getByRole('button', { name: /^Editar Netflix/ }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Eliminar' }).click();
    const confirm = page.getByRole('dialog', { name: '¿Eliminar este movimiento?' });
    await confirm.getByRole('button', { name: 'Eliminar' }).click();
    await expect(confirm).toContainText('Es la compra de un plan');
    await page.route('**/api/v1/transactions/t-1', ok());
    await confirm.getByRole('button', { name: 'Eliminar' }).click();
    await page.getByRole('button', { name: 'Deshacer' }).click();
    await expect(page.getByText('No se pudo recuperar. Es una cuota')).toBeVisible();
  });
});

test('pagar una tarjeta y anotar una compra con ella', async ({ page }) => {
  let balances = 0;
  await signedIn(page, {
    ...DATA,
    'GET /accounts/balances': (route) => {
      balances++;
      return ok([
        { accountId: 'cash', balance: 300, balanceBase: 300 },
        { accountId: 'visa', balance: -850, balanceBase: -850, debt: 850 },
      ])(route);
    },
  });
  await page.goto('/accounts');
  await expectSound(page);
  await page.getByRole('button', { name: 'Pagar Visa' }).click();
  await expect(page.getByRole('heading', { name: 'Pagar Visa' })).toBeVisible();
  await expect(amount(page)).toHaveValue('850.00');
  await expect(page.getByLabel('Hacia')).toHaveValue('visa');
  // Una tarjeta no se paga con una tarjeta: no se puede elegir
  await expect(page.getByLabel('Desde').getByRole('option')).toHaveText([
    'Mi efectivo',
    'Interbank',
    'Dólares (USD)',
  ]);
  await amount(page).fill('200');
  let request = sent(page, 'POST', '/transactions');
  await save(page).click();
  expect((await request).postDataJSON()).toEqual({
    type: 'TRANSFER',
    amount: 200,
    accountId: 'cash',
    toAccountId: 'visa',
    date: '2026-12-24',
    status: 'POSTED',
  });
  // La página, el formulario y, al guardar, la página otra vez
  await expect.poll(() => balances).toBe(3);
  await page.getByRole('button', { name: 'Compra con Visa' }).click();
  await expect(page.getByLabel('Cuenta', { exact: true })).toHaveValue('visa');
  await amount(page).fill('30');
  await page.getByLabel('Categoría').selectOption('Comida');
  request = sent(page, 'POST', '/transactions');
  await save(page).click();
  expect((await request).postDataJSON()).toMatchObject({ type: 'EXPENSE', accountId: 'visa' });
});

test('sin otra cuenta no se propone pagar la tarjeta con una tarjeta', async ({ page }) => {
  const cards = [
    { ...ACCOUNT, id: 'visa', name: 'Visa', type: 'CREDIT_CARD' },
    { ...ACCOUNT, id: 'amex', name: 'Amex', type: 'CREDIT_CARD' },
  ];
  await signedIn(page, {
    ...DATA,
    'GET /accounts': ok(cards),
    'GET /accounts/balances': ok([
      { accountId: 'visa', balance: -850, balanceBase: -850, debt: 850 },
      { accountId: 'amex', balance: 0, balanceBase: 0, debt: 0 },
    ]),
  });
  await page.goto('/accounts');
  await page.getByRole('button', { name: 'Pagar Visa' }).click();
  await expect(page.getByLabel('Desde').getByRole('option')).toHaveText(['No tienes otra cuenta']);
  await amount(page).fill('200');
  await save(page).click();
  await expect(page.getByText('Crea primero la cuenta de la que sale el dinero.')).toBeVisible();
  await expectSound(page);
});

test('al transferir, las tarjetas dejan de salir en «Desde» si el destino es una tarjeta', async ({
  page,
}) => {
  await openForm(page);
  await page.getByRole('radio', { name: 'Transferir' }).check();
  const cardInFrom = page.getByLabel('Desde').getByRole('option', { name: 'Visa' });
  // Sacar efectivo con la tarjeta sí se puede
  await expect(cardInFrom).toHaveCount(1);
  await page.getByLabel('Hacia').selectOption('Visa');
  await expect(cardInFrom).toHaveCount(0);
  await expect(page.getByLabel('Desde')).toHaveValue('cash');
  await page.getByLabel('Hacia').selectOption('Interbank');
  await expect(cardInFrom).toHaveCount(1);
});
