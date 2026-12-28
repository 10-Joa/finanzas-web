import { Page, expect, test } from '@playwright/test';
import { Answer, WORKSPACE, expectSound, ok, problem, signedIn } from './support';

const ACCOUNT = { type: 'SAVINGS', currency: 'PEN', openingBalance: 0, archived: false };
const HOUSE = {
  ...{ id: 'house', name: 'Remodelación casa', status: 'IN_PROGRESS', budgetTotal: 9000 },
  ...{ location: 'Cocina y sala', responsible: 'Rosa', note: 'Por partes' },
  ...{ startDate: '2026-11-16', endDate: '2026-12-27' },
};
const DOOR = { id: 'door', name: 'Puerta del patio', status: 'IDEA' };
const work = (id: string, name: string, budgetAmount?: number, areaId?: string) => ({
  ...{ id, name, budgetAmount, areaId, sortOrder: 0 },
});
const FLOOR = work('floor', 'Enchape', 2000, 'kitchen');
const pay = (id: string, date: string, more = {}) => ({
  ...{ id, date, type: 'EXPENSE', amount: 500, currency: 'PEN', accountId: 'bank' },
  ...{ categoryId: 'projects', projectId: 'house', projectItemId: 'floor', status: 'POSTED' },
  ...{ createdAt: '2026-11-01T10:00:00Z', createdBy: 'p-1', version: 0, ...more },
});
const NEXT = pay('p-3', '2026-12-26', { status: 'PLANNED' });
const HOUSE_SUMMARY = {
  ...{ project: HOUSE, budget: 9000, paid: 1700, remaining: 7300, durationWeeks: 6 },
  areas: [
    {
      ...{ area: { id: 'kitchen', name: 'Cocina', sortOrder: 0 }, budget: 2400, paid: 1500 },
      items: [
        { item: FLOOR, paid: 1000, remaining: 1000, status: 'PARTIAL' },
        {
          item: work('paint', 'Pintura', 400, 'kitchen'),
          ...{ paid: 500, remaining: -100, status: 'OVER_BUDGET' },
        },
      ],
    },
    { area: { id: 'room', name: 'Sala', sortOrder: 1 }, paid: 0, items: [] },
  ],
  unassignedItems: [{ item: work('van', 'Mudanza'), paid: 0, status: 'PENDING' }],
  plannedPayments: [NEXT],
};
const EMPTY = { paid: 0, areas: [], unassignedItems: [], plannedPayments: [] };
const DOOR_SUMMARY = { project: DOOR, ...EMPTY };
const PAID = [pay('p-2', '2026-11-30'), pay('p-1', '2026-11-23', { note: 'Adelanto a Rosa' })];

const DATA: Record<string, Answer> = {
  'GET /accounts': ok([
    { ...ACCOUNT, id: 'visa', name: 'Visa', type: 'CREDIT_CARD' },
    { ...ACCOUNT, id: 'usd', name: 'Ahorros', currency: 'USD' },
    { ...ACCOUNT, id: 'bank', name: 'Banco' },
  ]),
  'GET /accounts/balances': ok([
    { accountId: 'bank', balance: 800 },
    { accountId: 'usd', balance: 900 },
  ]),
  'GET /categories': ok([{ id: 'projects', name: 'Proyectos', kind: 'EXPENSE', archived: false }]),
  'GET /exchange-rates': ok([
    { id: 'r', fromCurrency: 'USD', toCurrency: 'PEN', rate: 3.7, date: '2026-12-01' },
  ]),
  'GET /projects': ok([DOOR, HOUSE]),
  'GET /projects/house/summary': ok(HOUSE_SUMMARY),
  'GET /projects/door/summary': ok(DOOR_SUMMARY),
  'GET /transactions': (route) =>
    ok({
      items: new URL(route.request().url()).searchParams.get('projectId') === 'house' ? PAID : [],
    })(route),
};
const capture =
  (sent: unknown[], answer: Answer): Answer =>
  (route) => {
    sent.push(route.request().postDataJSON());
    return answer(route);
  };
const list = (page: Page) => page.getByRole('list', { name: 'Tus proyectos' });
const region = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
/** Las tres vistas del proyecto. */
const see = (page: Page, view: 'Trabajos' | 'Por pagar' | 'Pagados') =>
  page.getByRole('radio', { name: view }).click();
/** Los pagos de una vista: van dentro de su mes. */
const payments = (page: Page, name: 'Pagos por pagar' | 'Pagos hechos') =>
  page.getByRole('list', { name }).getByRole('list').getByRole('listitem');
const row = (page: Page, name: string) => page.getByRole('listitem').filter({ hasText: name });

test.beforeEach(({ page }) => page.clock.setFixedTime(new Date('2026-12-24T15:00:00Z')));

test('la lista y el detalle: dos pantallas en el celular, una al lado de otra en la grande', async ({
  page,
}, { project }) => {
  await signedIn(page, DATA);
  await page.goto('/projects');
  await expect(list(page).getByRole('listitem')).toHaveCount(2);
  const house = list(page).getByRole('listitem').first();
  await expect(house).toContainText('Remodelación casa');
  await expect(house).toContainText('En curso');
  await expect(house).toContainText('Pagado S/ 1,700.00 de S/ 9,000.00 (18.9 %)');
  await expect(list(page).getByRole('listitem').last()).toContainText('Sin presupuesto todavía');
  const title = page.getByRole('heading', { level: 2, name: 'Remodelación casa' });
  const wide = project.name === 'escritorio';
  await expect(title).toBeVisible({ visible: wide });
  await expectSound(page);

  await house.getByRole('link').click();
  await expect(title).toBeVisible();
  await expect(list(page)).toBeVisible({ visible: wide });
  await expect(page.getByText('Cocina y sala · Responsable: Rosa')).toContainText(
    '16 nov – 27 dic 2026 · Por partes',
  );
  await expect(page.getByText('Quedan S/ 6,300.00 libres')).toBeVisible();
  await expect(page.getByText('6 semanas')).toBeVisible();
  await expect(page.getByText('Van 39 de 42 días. Queda poco: faltan 3 días.')).toBeVisible();
  await expectSound(page);
  if (!wide) {
    await page.getByRole('link', { name: 'Todos los proyectos' }).click();
    await expect(list(page)).toBeVisible();
    await expect(title).toBeHidden();
  }
});

test('el detalle: áreas, trabajos, pagos numerados y lo que no es de ningún trabajo', async ({
  page,
}) => {
  await signedIn(page, DATA);
  await page.goto('/projects?project=house');
  await expect(region(page, 'Cocina')).toContainText('Pagado S/ 1,500.00 de S/ 2,400.00');
  await expect(row(page, 'Enchape').first()).toContainText('Adelanto');
  await expect(row(page, 'Enchape').first()).toContainText('S/ 1,000.00 de S/ 2,000.00');
  await expect(row(page, 'Pintura')).toContainText('Pagado de más');
  await expect(row(page, 'Mudanza')).toContainText('Sin presupuesto');
  await expect(region(page, 'Sala')).toContainText('Sin trabajos todavía.');

  // Una cosa a la vez, cada una con cuántos hay
  const tabs = page.getByRole('group', { name: 'Ver' }).locator('label > span');
  for (const tab of await tabs.all()) {
    // El texto cabe entero y en una línea
    expect(await tab.evaluate((one) => one.scrollWidth - one.clientWidth)).toBe(0);
    expect((await tab.boundingBox())?.height).toBe(44);
  }
  await expect(page.getByRole('radio')).toHaveCount(3);
  await expect(page.getByRole('radio', { name: 'Trabajos 3' })).toBeChecked();
  await see(page, 'Pagados');
  await expect(page.getByRole('radio', { name: 'Pagados 2' })).toBeChecked();
  await expect(region(page, 'Cocina')).toHaveCount(0);
  const done = payments(page, 'Pagos hechos');
  await expect(done).toHaveCount(2);
  await expect(done.first()).toContainText('30 nov');
  await expect(done.first()).toContainText('Cocina · Pago 2 de 3 · Banco');
  await expect(done.last()).toContainText('Adelanto a Rosa');
  await expect(region(page, 'Pagos hechos')).toContainText('S/ 1,700.00');
  await expect(page.getByRole('heading', { name: 'Noviembre 2026' })).toBeVisible();
  await expect(page.getByText('S/ 200.00 se pagaron al proyecto en general')).toBeVisible();
  await expectSound(page);
  // Al pasar por encima se sombrea, y el texto se sigue leyendo
  const remove = done.first().getByRole('button', { name: /^Eliminar/ });
  await remove.hover();
  await expect(remove).toHaveCSS('background-color', 'rgb(253, 238, 232)');
  await expectSound(page);
  await see(page, 'Por pagar');
  await expect(done).toHaveCount(0);
  // Cuadra con «Falta pagar»: lo programado y lo que no tiene fecha
  await expect(page.getByText('S/ 500.00 programados y S/ 6,800.00 sin programar.')).toBeVisible();
  await expect(region(page, 'Por pagar').locator('.summary')).toContainText('S/ 7,300.00');
  await expect(region(page, 'Por pagar').locator('.scheduled')).toContainText(
    'S/ 500.001 pago con fecha',
  );
  await expect(region(page, 'Por pagar').locator('.free')).toContainText('S/ 6,800.00');
  const planned = payments(page, 'Pagos por pagar');
  await expect(planned).toContainText('Cocina · Pago 3 de 3 · Banco');
  await expectSound(page);
  await planned.getByRole('button', { name: /Toca para confirmar/ }).click();
  await expect(page.getByRole('dialog', { name: 'Marcar como pagado' })).toBeVisible();
});

test('crear uno solo con el nombre y seguir en él', async ({ page }) => {
  let created = false;
  const sent: unknown[] = [];
  const trip = { id: 'trip', name: 'Viaje', status: 'IDEA' };
  await signedIn(page, {
    ...DATA,
    'GET /projects': (route) => ok(created ? [trip] : [])(route),
    'GET /projects/trip/summary': ok({ project: trip, ...EMPTY }),
    'POST /projects': capture(sent, (route) => {
      created = true;
      return ok(trip, 201)(route);
    }),
  });
  await page.goto('/projects');
  await expect(page.getByText('Aún no tienes proyectos')).toBeVisible();
  await page.getByRole('button', { name: '+ Nuevo proyecto' }).click();
  await page.getByRole('button', { name: 'Crear proyecto' }).click();
  await expect(page.getByText('Escribe un nombre.')).toBeVisible();
  // El estado se elige: ninguno viene marcado
  const state = page.getByLabel('Estado');
  await expect(state).toHaveValue('');
  await expect(page.getByText('Elige un estado.')).toBeVisible();
  await expect(state.getByRole('option')).toHaveText([
    'Elige un estado',
    'Idea',
    'Planificado',
    'En curso',
    'Terminado',
    'Cancelado',
  ]);
  await state.selectOption('IDEA');
  await expect(page.getByText('Al agregarle trabajos pasará solo a «Planificado».')).toBeVisible();
  await page.getByText('Fechas, lugar y responsable (opcional)').click();
  await expectSound(page);
  await page.getByLabel('Empieza').fill('2026-12-20');
  await page.getByLabel('Termina').fill('2026-12-10');
  await page.getByLabel('Nombre', { exact: true }).fill('Viaje');
  await page.getByRole('button', { name: 'Crear proyecto' }).click();
  await expect(page.getByText('No puede terminar antes de empezar.')).toBeVisible();
  await page.getByLabel('Empieza').fill('');
  await page.getByLabel('Termina').fill('');
  await page.getByRole('button', { name: 'Crear proyecto' }).click();
  await expect(page.getByText('Proyecto creado.')).toBeVisible();
  await expect(page).toHaveURL('/projects?project=trip');
  await expect(page.getByRole('heading', { level: 2, name: 'Viaje' })).toBeVisible();
  await expect(page.getByRole('button', { name: '+ Agregar trabajo' })).toBeVisible();
  expect(sent).toEqual([{ name: 'Viaje', status: 'IDEA' }]);
});

test('editar conserva lo demás de la ficha', async ({ page }) => {
  const sent: unknown[] = [];
  await signedIn(page, { ...DATA, 'PUT /projects/house': capture(sent, ok(HOUSE)) });
  await page.goto('/projects?project=house');
  await page.getByRole('button', { name: 'Editar proyecto', exact: true }).click();
  await expect(page.getByText('Tus trabajos suman S/ 2,400.00.')).toBeVisible();
  await expectSound(page);
  await page.getByLabel('Estado').selectOption('DONE');
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(page.getByText('Cambios guardados.')).toBeVisible();
  const { id, ...rest } = HOUSE;
  expect(id).toBe('house');
  expect(sent).toEqual([{ ...rest, status: 'DONE' }]);
});

test('agregar un trabajo con un área nueva, sin repetirla si algo falla', async ({ page }) => {
  let areas: unknown[] = [];
  const [newAreas, items]: unknown[][] = [[], []];
  const door = { ...DOOR, budgetTotal: 900 };
  await signedIn(page, {
    ...DATA,
    'GET /projects': ok([door]),
    'GET /projects/door/summary': (route) =>
      ok({ project: door, ...EMPTY, budget: 900, remaining: 900, areas })(route),
    'POST /projects/door/areas': capture(newAreas, (route) => {
      const area = { id: 'patio', name: 'Patio', sortOrder: 0 };
      areas = [{ area, paid: 0, items: [] }];
      return ok(area, 201)(route);
    }),
    'POST /projects/door/items': capture(items, (route) =>
      items.length === 1
        ? problem(422, 'ITEM_NOT_IN_PROJECT', 'El área no pertenece al proyecto')(route)
        : ok(work('hinge', 'Bisagras'), 201)(route),
    ),
  });
  await page.goto('/projects?project=door');
  await page.getByRole('button', { name: '+ Agregar trabajo' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Trabajo', { exact: true }).fill('Bisagras');
  await dialog.getByLabel(/^Presupuesto/).fill('120');
  await expect(dialog.getByText('te quedarían S/ 780.00 libres de los S/ 900.00')).toBeVisible();
  await dialog.getByLabel(/^Presupuesto/).fill('1000');
  await expect(dialog.getByText('costaría S/ 1,000.00: S/ 100.00 más que')).toBeVisible();
  await dialog.getByLabel(/^Presupuesto/).fill('120');
  await dialog.getByLabel('Área (opcional)').selectOption('new');
  const add = dialog.getByRole('button', { name: 'Agregar' });
  await add.click();
  await expect(dialog.getByText('Escribe el nombre del área.')).toBeVisible();
  await expectSound(page);
  await dialog.getByLabel('Nombre de la nueva área').fill('Patio');
  await add.click();
  await expect(dialog.getByRole('alert')).toBeVisible();
  await add.click();
  await expect(page.getByText('Trabajo agregado.')).toBeVisible();
  expect(newAreas).toEqual([{ name: 'Patio' }]);
  expect(items.at(-1)).toEqual({ name: 'Bisagras', budgetAmount: 120, areaId: 'patio' });
});

test('eliminar: el trabajo con pagos dice por qué no; el área vacía y el proyecto sin pagos, sí', async ({
  page,
}) => {
  const removed: string[] = [];
  const gone =
    (name: string): Answer =>
    (route) => {
      removed.push(name);
      return ok()(route);
    };
  await signedIn(page, {
    ...DATA,
    'GET /projects': (route) => ok(removed.includes('door') ? [HOUSE] : [DOOR, HOUSE])(route),
    'DELETE /projects/house/items/floor': problem(
      409,
      'ITEM_HAS_PAYMENTS',
      'El trabajo tiene pagos',
    ),
    'DELETE /projects/house/items/van': gone('van'),
    'DELETE /projects/house/areas/room': gone('room'),
    'DELETE /projects/door': gone('door'),
  });
  await page.goto('/projects?project=house');
  // También desde dentro de «Editar»
  await page.getByRole('button', { name: 'Editar Mudanza', exact: true }).click();
  await page.getByRole('button', { name: 'Eliminar', exact: true }).click();
  const ask = page.getByRole('dialog', { name: '¿Eliminar este trabajo?' });
  await ask.getByRole('button', { name: 'Eliminar' }).click();
  await expect(page.getByText('Trabajo eliminado.')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await page.getByRole('button', { name: 'Eliminar Enchape', exact: true }).click();
  await ask.getByRole('button', { name: 'Eliminar' }).click();
  await expect(ask).toContainText('El trabajo tiene pagos');
  await ask.getByRole('button', { name: 'Cancelar' }).click();

  await page.getByRole('button', { name: 'Eliminar área Sala' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Eliminar' }).click();
  await expect(page.getByText('Área eliminada.')).toBeVisible();

  await page.goto('/projects?project=door');
  await page.getByRole('button', { name: 'Eliminar', exact: true }).click();
  await page.getByRole('button', { name: 'Eliminar proyecto' }).click();
  await expect(page.getByText('Proyecto eliminado.')).toBeVisible();
  await expect(page).toHaveURL('/projects');
  await expect(list(page)).not.toContainText('Puerta del patio');
  expect(removed).toEqual(['van', 'room', 'door']);
});

test('con pagos hechos no se ofrece eliminar el proyecto, aunque no quede ninguno programado', async ({
  page,
}) => {
  const summary = { ...HOUSE_SUMMARY, plannedPayments: [] };
  await signedIn(page, { ...DATA, 'GET /projects/house/summary': ok(summary) });
  await page.goto('/projects?project=house');
  await expect(page.getByRole('radio', { name: 'Pagados 2' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Eliminar', exact: true })).toHaveCount(0);
});

test('un pago hecho se edita y se elimina desde su fila', async ({ page }) => {
  let deleted = false;
  await signedIn(page, {
    ...DATA,
    'GET /transactions': (route) => ok({ items: deleted ? [PAID[0]] : PAID })(route),
    'DELETE /transactions/p-1': (route) => {
      deleted = true;
      return ok()(route);
    },
  });
  await page.goto('/projects?project=house');
  await see(page, 'Pagados');
  const done = payments(page, 'Pagos hechos');
  const advance = done.filter({ hasText: 'Adelanto a Rosa' });
  await advance.getByRole('button', { name: /^Editar/ }).click();
  await expect(page.getByLabel('Nota (opcional)')).toHaveValue('Adelanto a Rosa');
  await page.getByRole('dialog').getByRole('button', { name: 'Cancelar' }).click();
  await advance.getByRole('button', { name: /^Eliminar/ }).click();
  const ask = page.getByRole('dialog', { name: '¿Eliminar este movimiento?' });
  await expect(ask).toContainText('«Adelanto a Rosa», S/ 500.00, del 23 nov.');
  await ask.getByRole('button', { name: 'Eliminar' }).click();
  await expect(page.getByText('Movimiento eliminado.')).toBeVisible();
  await expect(done).toHaveCount(1);
});

test('avisa si el proyecto costaría más que su presupuesto, y sin total es la suma', async ({
  page,
}) => {
  let total: number | undefined = 1500;
  const summary = () => ({
    ...{ project: { ...HOUSE, budgetTotal: total }, budget: total ?? 2400, paid: 700 },
    areas: [],
    unassignedItems: [
      { item: work('van', 'Mudanza', 2000), paid: 500, status: 'PARTIAL' },
      { item: work('paint', 'Pintura', 400), paid: 0, status: 'PENDING' },
    ],
    plannedPayments: [],
  });
  await signedIn(page, { ...DATA, 'GET /projects/house/summary': (route) => ok(summary())(route) });
  await page.goto('/projects?project=house');
  await expect(page.locator('.notice.warning')).toContainText(
    'El proyecto costaría S/ 2,600.00: S/ 1,100.00 más que su presupuesto. ' +
      'Son S/ 700.00 pagados y S/ 1,900.00 que faltan de tus trabajos.',
  );
  await expectSound(page);
  await page.getByRole('button', { name: 'Cambiar el presupuesto' }).click();
  await expect(page.getByRole('dialog', { name: 'Editar proyecto' })).toBeVisible();
  total = 3000;
  await page.reload();
  await expect(page.getByText('Quedan S/ 400.00 libres')).toBeVisible();
  total = 2600;
  await page.reload();
  await expect(page.getByText('No queda nada libre.')).toBeVisible();
  total = undefined;
  await page.reload();
  await expect(page.getByText('La suma de tus trabajos.')).toBeVisible();
  await expect(page.locator('.notice.warning')).toHaveCount(0);
});

test('un trabajo cuenta lo ya pagado y programado, y el aviso cambia con cada monto', async ({
  page,
}) => {
  const planned = pay('p-9', '2026-12-28', { status: 'PLANNED', amount: 13.75, amountBase: 13.75 });
  let tv: number | undefined;
  const summary = () => ({
    ...{ project: { ...HOUSE, budgetTotal: 2100 }, budget: 2100, paid: 2000, remaining: 100 },
    areas: [],
    // Quedan 1,000 pagados que no son de ningún trabajo
    unassignedItems: [
      { item: work('bath', 'Baño', 800), paid: 1000, status: 'OVER_BUDGET' },
      ...(tv ? [{ item: work('tv', 'Televisor', tv), paid: 0, status: 'PENDING' }] : []),
    ],
    plannedPayments: [{ ...planned, projectItemId: undefined }],
  });
  await signedIn(page, { ...DATA, 'GET /projects/house/summary': (route) => ok(summary())(route) });
  await page.goto('/projects?project=house');
  await expect(page.getByText('Quedan S/ 86.25 libres')).toBeVisible();
  await page.getByRole('button', { name: '+ Trabajo' }).click();
  const dialog = page.getByRole('dialog');
  const notice = dialog.locator('.notice');
  const budget = dialog.getByLabel(/^Presupuesto/);
  await budget.fill('10000');
  const cost =
    'el proyecto costaría S/ 12,013.75: S/ 9,913.75 más que su presupuesto de S/ 2,100.00. ' +
    'Son S/ 2,000.00 pagados, S/ 13.75 programados y S/ 10,000.00 que faltan de tus trabajos.';
  await expect(notice).toHaveText(
    `Te quedan S/ 86.25 libres. Con este trabajo ${cost} Puedes guardarlo igual.`,
  );
  await expect(notice).toHaveClass(/warning/);
  await expectSound(page);
  await budget.fill('100');
  await expect(notice).toContainText('costaría S/ 2,113.75: S/ 13.75 más');
  await budget.fill('86.25');
  await expect(notice).toHaveText(
    'Con este trabajo te quedarían S/ 0.00 libres de los S/ 2,100.00 del proyecto.',
  );
  await expect(notice).not.toHaveClass(/warning/);

  // Ya guardado, al editarlo cada cambio se nota
  tv = 50;
  await page.reload();
  await expect(page.getByText('Quedan S/ 36.25 libres')).toBeVisible();
  await page.getByRole('button', { name: 'Editar Televisor' }).click();
  await expect(notice).toContainText('te quedarían S/ 36.25 libres');
  await budget.fill('60');
  await expect(notice).toContainText('te quedarían S/ 26.25 libres');
  await budget.fill('1000');
  await expect(notice).toContainText('Con este trabajo el proyecto costaría S/ 3,013.75');
  await expect(notice).toHaveClass(/warning/);
  await expect(notice).not.toContainText('Te quedan');
  await dialog.getByRole('button', { name: 'Cancelar' }).click();
  await page.getByRole('button', { name: 'Editar Baño' }).click();
  await budget.fill('700');
  await expect(notice).toContainText('ya tiene S/ 1,000.00 en pagos, más que ese monto');
  await expect(notice).toHaveClass(/warning/);

  // El aviso del proyecto da las mismas cifras
  tv = 10000;
  await page.reload();
  await expect(page.locator('.notice.warning')).toContainText(cost.replace(' de S/ 2,100.00', ''), {
    ignoreCase: true,
  });
});

test('el aviso del proyecto sale solo cuando falta pagar trabajos y no alcanza', async ({
  page,
}) => {
  const of = (paid: number, budget: number, inJob: number, planned = 0) => ({
    ...{ project: { ...HOUSE, budgetTotal: budget }, budget, paid, remaining: budget - paid },
    areas: [],
    plannedPayments: planned
      ? [pay('p-9', '2026-12-28', { status: 'PLANNED', amount: planned })]
      : [],
    unassignedItems: [{ item: work('van', 'Mudanza', 300), paid: inJob, status: 'PARTIAL' }],
  });
  let summary = of(250, 500, 0);
  await signedIn(page, { ...DATA, 'GET /projects/house/summary': (route) => ok(summary)(route) });
  await page.goto('/projects?project=house');
  const over = page.locator('.notice.warning');
  await expect(over).toContainText('costaría S/ 550.00: S/ 50.00 más');
  const show = async (...values: Parameters<typeof of>) => {
    summary = of(...values);
    await page.reload();
    await expect(page.getByText('Mudanza')).toBeVisible();
    await expect(over).toHaveCount(0);
  };
  // Pagado entero, aunque sin decir de qué trabajo: ya terminó
  await show(300, 300, 0);
  await expect(page.getByText('Terminado: ya pagaste todo.')).toBeVisible();
  // Pagado de más, y con otro pago por venir: lo dice su tarjeta
  await show(400, 300, 400, 10);
  await expect(page.locator('app-figures')).toContainText('Pagado de más');
  // El trabajo sigue pendiente: no dice que ya está pagado
  await show(300, 1500, 0);
  await expect(page.getByText('Quedan S/ 900.00 libres')).toBeVisible();
  await expect(page.getByText('Ya pagaste todos los trabajos')).toHaveCount(0);
});

test('«Pagado» lleva a los pagos hechos', async ({ page }) => {
  await signedIn(page, DATA);
  await page.goto('/projects?project=house');
  const views = page.getByRole('group', { name: 'Ver' });
  await expect(views).toBeAttached();
  // En toda la tarjeta, no solo en el texto
  await page
    .locator('app-figures .card', { hasText: 'Pagado' })
    .click({ position: { x: 20, y: 20 } });
  await expect(page.getByRole('heading', { name: 'Pagos hechos' })).toBeInViewport();
  await expect(views).toBeFocused();
  await page.getByRole('button', { name: 'Ver por pagar' }).click();
  await expect(page.getByRole('radio', { name: 'Por pagar 1' })).toBeChecked();
  // Sin nada pagado no hay a dónde ir
  await page.goto('/projects?project=door');
  await expect(page.getByRole('button', { name: 'Poner fechas' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Ver / })).toHaveCount(0);
  // Otro proyecto empieza por sus trabajos
  await expect(page.getByRole('radio', { name: 'Trabajos 0' })).toBeChecked();
  await see(page, 'Por pagar');
  await expect(page.getByText('No hay pagos programados.')).toBeVisible();
  await see(page, 'Pagados');
  await expect(page.getByText('Aún no hay pagos.')).toBeVisible();
  await expectSound(page);
});

test('el plazo: días que van, color y calendario', async ({ page }) => {
  let project: object = HOUSE;
  await signedIn(page, {
    ...DATA,
    'GET /projects/house/summary': (route) => ok({ ...HOUSE_SUMMARY, project })(route),
  });
  await page.goto('/projects?project=house');
  const card = page.locator('app-figures .card', { hasText: 'Duración' });
  await expect(card.locator('.track span')).toHaveClass('medium');
  await page.getByRole('button', { name: 'Ver calendario' }).click();
  const dialog = page.getByRole('dialog', { name: 'Duración' });
  await expect(dialog).toContainText('Del 16 nov 2026 al 27 dic 2026.');
  await expect(dialog).toContainText('Van 39 de 42 días. Queda poco: faltan 3 días.');
  await expect(dialog.getByText('Noviembre 2026')).toBeVisible();
  await expect(dialog.locator('.grid .past')).toHaveCount(39);
  await expect(dialog.locator('.grid .left')).toHaveCount(3);
  await expect(dialog.locator('.grid .today')).toHaveText('24');
  await expectSound(page);
  await dialog.getByRole('button', { name: 'Cambiar fechas' }).click();
  await expect(page.getByRole('dialog', { name: 'Editar proyecto' })).toBeVisible();

  project = { ...HOUSE, endDate: '2026-12-20' };
  await page.reload();
  await expect(card).toContainText('Fuera de plazo: 4 días de retraso.');
  await expect(card.locator('.track span')).toHaveClass('high');
  await expectSound(page);
  await page.getByRole('button', { name: 'Ver calendario' }).click();
  await expect(dialog.locator('.grid .late')).toHaveCount(4);
  await expectSound(page);

  // Terminado, el plazo ya no corre
  project = { ...HOUSE, endDate: '2026-12-20', status: 'DONE' };
  await page.reload();
  await expect(card).toContainText('6 semanas');
  await expect(card).not.toContainText(/plazo|días/);
});

test('cambiar el nombre de un área', async ({ page }) => {
  const sent: unknown[] = [];
  await signedIn(page, { ...DATA, 'PUT /projects/house/areas/kitchen': capture(sent, ok()) });
  await page.goto('/projects?project=house');
  await page.getByRole('button', { name: 'Editar área Cocina' }).click();
  await page.getByLabel('Nombre del área').fill(' Cocina grande ');
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(page.getByText('Cambios guardados.')).toBeVisible();
  expect(sent).toEqual([{ name: 'Cocina grande' }]);
});

test('registrar un pago: comprueba el saldo, dice cómo queda y reintenta sin duplicar', async ({
  page,
}) => {
  const sent: unknown[] = [];
  const keys: (string | undefined)[] = [];
  await signedIn(page, {
    ...DATA,
    'POST /projects/house/payments': (route) => {
      sent.push(route.request().postDataJSON());
      keys.push(route.request().headers()['idempotency-key']);
      return sent.length === 1 ? route.abort() : ok(PAID[0], 201)(route);
    },
  });
  await page.goto('/projects?project=house');
  await page.getByRole('button', { name: 'Pagar Enchape', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Registrar pago' });
  const save = dialog.getByRole('button', { name: 'Guardar pago' });
  await expect(dialog).toContainText('Tienes programado un pago de S/ 500.00 para el 26 dic');
  // No la tarjeta ni la de dólares, aunque vayan antes
  await expect(dialog.getByLabel('Cuenta')).toHaveValue('bank');
  await expect(dialog.getByLabel('Nota (opcional)')).toHaveValue('Enchape');
  await dialog.getByRole('button', { name: 'Poner lo que falta: S/ 1,000.00' }).click();
  await expect(dialog).toContainText('«Enchape» queda en Pagado: S/ 2,000.00 de S/ 2,000.00.');
  await save.click();
  await expect(dialog.getByText('En «Banco» tienes S/ 800.00: no alcanza.')).toBeVisible();
  await expectSound(page);
  await dialog.getByLabel('Fecha').fill('2026-12-25');
  await dialog.getByLabel(/^Monto/).fill('500');
  await expect(dialog).toContainText('«Enchape» queda en Adelanto: S/ 1,500.00 de S/ 2,000.00.');
  await save.click();
  await expect(dialog.getByText('Ese día aún no llega.')).toBeVisible();
  await dialog.getByLabel('Fecha').fill('2026-11-30');
  await expect(dialog.getByText('Ya hay un pago igual ese día')).toBeVisible();
  await dialog.getByLabel('Fecha').fill('2026-12-23');
  await expect(dialog.getByText('Ya hay un pago igual ese día')).toHaveCount(0);
  await save.click();
  await expect(dialog.getByRole('alert')).toBeVisible();
  await save.click();
  await expect(page.getByText('Pago guardado.')).toBeVisible();
  const body = { amount: 500, date: '2026-12-23', accountId: 'bank' };
  expect(sent[1]).toEqual({ ...body, projectItemId: 'floor', note: 'Enchape' });
  expect(keys[0]).toBeTruthy();
  expect(keys[1]).toBe(keys[0]);
});

test('en otra moneda el tipo de cambio va con el pago, y el programado se confirma en vez de repetirse', async ({
  page,
}) => {
  const order: unknown[] = [];
  await signedIn(page, {
    ...DATA,
    // Es solo para proponerlo la próxima vez: si falla, el pago ya está bien guardado
    'PUT /exchange-rates': capture(order, problem(500, 'INTERNAL_ERROR', 'Falló')),
    'POST /projects/house/payments': capture(order, ok(PAID[0], 201)),
  });
  await page.goto('/projects?project=house');
  await page.getByRole('button', { name: '+ Registrar pago' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Cuenta').selectOption('usd');
  await expect(dialog.getByLabel(/^Tipo de cambio/)).toHaveValue('3.7');
  await dialog.getByLabel(/^Tipo de cambio/).fill('4');
  await dialog.getByLabel(/^Monto \(USD\)/).fill('100');
  await expect(dialog).toContainText('El proyecto queda con S/ 2,100.00 pagados de S/ 9,000.00.');
  await dialog.getByRole('button', { name: 'Guardar pago' }).click();
  await expect(page.getByText('Pago guardado.')).toBeVisible();
  expect(order).toEqual([
    { amount: 100, date: '2026-12-24', accountId: 'usd', exchangeRate: 4 },
    { fromCurrency: 'USD', toCurrency: 'PEN', date: '2026-12-24', rate: 4 },
  ]);

  // Tras un pago se ven los pagos
  await expect(page.getByRole('radio', { name: 'Pagados 2' })).toBeChecked();
  await see(page, 'Trabajos');
  await page.getByRole('button', { name: 'Pagar Enchape', exact: true }).click();
  await page.getByRole('button', { name: 'Es ese: confirmarlo' }).click();
  await expect(page.getByRole('dialog', { name: 'Marcar como pagado' })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(1);
});

test('programar pagos: reparte lo que falta y no se repite tras un corte', async ({ page }) => {
  const sent: unknown[] = [];
  const first = pay('n-1', '2027-01-31', { status: 'PLANNED', amount: 166.66 });
  await signedIn(page, {
    ...DATA,
    'GET /projects/house/summary': (route) =>
      ok({ ...HOUSE_SUMMARY, plannedPayments: sent.length > 0 ? [NEXT, first] : [NEXT] })(route),
    // Llegó, pero la respuesta se perdió
    'POST /projects/house/payment-plan': capture(sent, (route) => route.abort()),
  });
  await page.goto('/projects?project=house');
  await page.getByRole('button', { name: 'Programar pagos' }).click();
  const dialog = page.getByRole('dialog');
  // Faltan 7300 y ya hay 500 programados
  await expect(dialog.getByLabel(/^Total por pagar/)).toHaveValue('6,800.00');
  await dialog.getByLabel('Trabajo').selectOption('floor');
  await expect(dialog.getByLabel(/^Total por pagar/)).toHaveValue('500.00');
  const save = dialog.getByRole('button', { name: 'Programar' });
  await dialog.getByLabel('N.º de pagos').fill('61');
  await save.click();
  await expect(dialog.getByText('Escribe un número del 1 al 60.')).toBeVisible();
  await dialog.getByLabel('N.º de pagos').fill('3');
  await dialog.getByLabel('Primer pago').fill('2027-01-31');
  await expect(dialog).toContainText(
    '2 pagos de S/ 166.66 y el último de S/ 166.68, del 31 ene 2027 al 31 mar 2027.',
  );
  await expectSound(page);
  await save.click();
  await expect(dialog.getByRole('alert')).toBeVisible();
  await save.click();
  await expect(page.getByText('Pagos programados.')).toBeVisible();
  // Se ven enseguida
  await expect(page.getByRole('radio', { name: 'Por pagar 2' })).toBeChecked();
  expect(sent).toEqual([
    {
      ...{ accountId: 'bank', projectItemId: 'floor' },
      payments: [
        { amount: 166.66, date: '2027-01-31' },
        { amount: 166.66, date: '2027-02-28' },
        { amount: 166.68, date: '2027-03-31' },
      ],
    },
  ]);
});

test('quien solo consulta no puede cambiar nada, y sin cuentas no se paga', async ({ page }) => {
  await signedIn(page, { ...DATA, 'GET /workspaces': ok([{ ...WORKSPACE, role: 'VIEWER' }]) });
  await page.goto('/projects?project=house');
  const actions = page
    .getByRole('main')
    .getByRole('button', { name: /Pagar|Editar|\+|Eliminar|Toca|Programar/ });
  await expect(region(page, 'Cocina')).toBeVisible();
  await expect(actions).toHaveCount(0);
  await see(page, 'Por pagar');
  await expect(payments(page, 'Pagos por pagar')).toHaveCount(1);
  await expect(actions).toHaveCount(0);
  await see(page, 'Pagados');
  await expect(payments(page, 'Pagos hechos')).toHaveCount(2);
  await expect(actions).toHaveCount(0);
});

test('sin cuentas dice que hace falta una para pagar', async ({ page }) => {
  await signedIn(page, { ...DATA, 'GET /accounts': ok([]) });
  await page.goto('/projects?project=door');
  await expect(page.getByText('Para anotar pagos necesitas una cuenta.')).toBeVisible();
  await expect(page.getByRole('button', { name: /pago|Pagar/ })).toHaveCount(0);
  await expectSound(page);
});

test('en el Resumen, un pago sin nota dice de qué proyecto es', async ({ page }) => {
  await signedIn(page, {
    ...DATA,
    'GET /transactions': (route) =>
      ok({ items: route.request().url().includes('PLANNED') ? [NEXT] : [] })(route),
  });
  await page.goto('/summary');
  await expect(page.getByRole('region', { name: 'Pendientes' })).toContainText('Remodelación casa');
});

test('los importes caben enteros con la lista al lado, también en una pantalla mediana', async ({
  page,
}, { project }) => {
  test.skip(project.name !== 'escritorio', 'Solo hay dos columnas en pantallas grandes');
  await signedIn(page, DATA);
  await page.goto('/projects');
  for (const width of [1024, 1280]) {
    await page.setViewportSize({ width, height: 760 });
    for (const amount of ['S/ 9,000.00', 'S/ 1,700.00', 'S/ 7,300.00']) {
      const box = await page
        .getByRole('definition')
        .getByText(amount, { exact: true })
        .boundingBox();
      // Una sola línea
      expect(box?.height).toBeLessThan(40);
    }
  }
});

test('lo programado de más se avisa, y sin presupuesto solo cuenta lo programado', async ({
  page,
}) => {
  let more: object = { budget: 2000, remaining: 300 };
  await signedIn(page, {
    ...DATA,
    'GET /projects/house/summary': (route) => ok({ ...HOUSE_SUMMARY, ...more })(route),
  });
  await page.goto('/projects?project=house');
  await page.getByRole('button', { name: 'Ver por pagar' }).click();
  const section = region(page, 'Por pagar');
  await expect(section).toContainText('Programaste S/ 200.00 más de lo que falta');
  await expect(section.locator('.free')).toHaveCount(0);
  await expectSound(page);
  more = { budget: undefined, remaining: undefined };
  await page.reload();
  await see(page, 'Por pagar');
  await expect(section.locator('.summary')).toContainText('S/ 500.00');
  await expect(section).not.toContainText(/Programaste|Sin programar/);
  // Sin nada programado, todo lo que falta está sin fecha y se programa ahí mismo
  more = { plannedPayments: [] };
  await page.reload();
  await page.getByRole('button', { name: 'Ver por pagar' }).click();
  await expect(section.locator('.free')).toContainText('S/ 7,300.00');
  await expectSound(page);
  await section.getByRole('button', { name: 'Programar lo que falta' }).click();
  await expect(page.getByLabel(/^Total por pagar/)).toHaveValue('7,300.00');
});

test('tras programar no dice que no hay pagos mientras llegan', async ({ page }) => {
  let sent = false;
  let arrive: () => void = () => undefined;
  const arrived = new Promise<void>((resolve) => (arrive = resolve));
  await signedIn(page, {
    ...DATA,
    'GET /projects/door/summary': async (route) => {
      if (sent) await arrived;
      return ok({ ...DOOR_SUMMARY, plannedPayments: sent ? [NEXT] : [] })(route);
    },
    'POST /projects/door/payment-plan': (route) => {
      sent = true;
      return ok([NEXT], 201)(route);
    },
  });
  await page.goto('/projects?project=door');
  await page.getByRole('button', { name: 'Programar pagos' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel(/^Total por pagar/).fill('500');
  await dialog.getByRole('button', { name: 'Programar' }).click();
  await expect(region(page, 'Por pagar')).toBeVisible();
  await expect(page.getByText('No hay pagos programados.')).toHaveCount(0);
  arrive();
  await expect(payments(page, 'Pagos por pagar')).toHaveCount(1);
});

test('mientras cargan los datos no se puede crear: antes se tocaba y no pasaba nada', async ({
  page,
}) => {
  let arrive: () => void = () => undefined;
  const arrived = new Promise<void>((resolve) => (arrive = resolve));
  await signedIn(page, {
    ...DATA,
    'GET /projects': async (route) => {
      await arrived;
      return ok([])(route);
    },
  });
  await page.goto('/projects');
  const create = page.getByRole('button', { name: '+ Nuevo proyecto' });
  await expect(create).toBeDisabled();
  arrive();
  await create.click();
  await expect(page.getByRole('dialog', { name: 'Nuevo proyecto' })).toBeVisible();
});

const status = (page: Page) => page.locator('app-project-detail header .tag');
const named = (id: string, name: string, more = {}) => ({ id, name, status: 'IDEA', ...more });
/** Una lista de proyectos, cada uno con su resumen. */
const many = (
  all: { project: { id: string }; [key: string]: unknown }[],
): Record<string, Answer> => ({
  ...DATA,
  'GET /projects': ok(all.map(({ project }) => project)),
  ...Object.fromEntries(
    all.map((one) => [`GET /projects/${one.project.id}/summary`, ok({ ...EMPTY, ...one })]),
  ),
});

test('el estado avanza solo al pagar, termina al completarlo y retrocede si se quita un pago', async ({
  page,
}, { project: { name: size } }) => {
  // Guardado como Planificado: nadie lo cambia a mano
  const project = named('trip', 'Viaje', { status: 'PLANNED', budgetTotal: 900 });
  let paid = 0;
  await signedIn(page, {
    ...DATA,
    'GET /projects': ok([DOOR, project]),
    'GET /projects/trip/summary': (route) =>
      ok({ project, ...EMPTY, budget: 900, paid, remaining: 900 - paid })(route),
    'POST /projects/trip/payments': (route) => {
      paid += (route.request().postDataJSON() as { amount: number }).amount;
      return ok(pay('n', '2026-12-24'), 201)(route);
    },
  });
  // Sin elegirlo en la dirección: al terminar baja en la lista, pero se sigue viendo
  await page.goto('/projects');
  if (size !== 'escritorio') {
    await page.getByRole('link', { name: 'Viaje' }).click();
  }
  await expect(status(page)).toHaveText('Planificado');
  const settle = async (amount: string) => {
    await page.getByRole('button', { name: '+ Registrar pago' }).click();
    await page.getByLabel(/^Monto/).fill(amount);
    await page.getByLabel('Cuenta').selectOption('Banco');
    await page.getByRole('button', { name: 'Guardar pago' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  };
  await settle('400');
  await expect(status(page)).toHaveText('En curso');
  await settle('500');
  await expect(status(page)).toHaveText('Terminado');
  await expect(page.getByText('Terminado: ya pagaste todo.')).toBeVisible();
  // Está pagado: reabrirlo no serviría, y ya no hay nada que terminar
  await expect(page.getByRole('button', { name: /^Reabrir|^Marcar como terminado/ })).toHaveCount(
    0,
  );
  await expectSound(page);
  paid = 400;
  await page.reload();
  await expect(status(page)).toHaveText('En curso');
});

test('a mano también se termina y se reabre', async ({ page }) => {
  let project = { ...DOOR, status: 'IN_PROGRESS', budgetTotal: 900, note: 'De madera' };
  let plannedPayments: unknown[] = [];
  const sent: unknown[] = [];
  await signedIn(page, {
    ...DATA,
    'GET /projects': (route) => ok([project])(route),
    'GET /projects/door/summary': (route) =>
      ok({ ...EMPTY, project, budget: 900, remaining: 900, plannedPayments })(route),
    'PUT /projects/door': capture(sent, (route) => {
      project = { ...project, ...(route.request().postDataJSON() as typeof project) };
      return ok(project)(route);
    }),
  });
  await page.goto('/projects?project=door');
  await page.getByRole('button', { name: 'Marcar como terminado' }).click();
  await expect(status(page)).toHaveText('Terminado');
  await expect(page.getByText('ya pagaste todo')).toHaveCount(0);
  await page.getByRole('button', { name: 'Reabrir' }).click();
  await expect(status(page)).toHaveText('En curso');
  const rest = { name: DOOR.name, budgetTotal: 900, note: 'De madera' };
  expect(sent).toEqual([
    { ...rest, status: 'DONE' },
    { ...rest, status: 'IN_PROGRESS' },
  ]);

  // Con pagos programados pregunta antes
  plannedPayments = [NEXT];
  await page.reload();
  await page.getByRole('button', { name: 'Marcar como terminado' }).click();
  const ask = page.getByRole('dialog', { name: '¿Terminar con pagos pendientes?' });
  await expect(ask).toContainText('Queda 1 pago programado.');
  await expectSound(page);
  await ask.getByRole('button', { name: 'Marcar como terminado' }).click();
  await expect(status(page)).toHaveText('Terminado');
});

test('al editar, lo que avanzó solo no queda fijo y no se ofrece volver atrás', async ({
  page,
}) => {
  const project = { ...HOUSE, status: 'PLANNED' };
  const sent: unknown[] = [];
  await signedIn(page, {
    ...DATA,
    'GET /projects/house/summary': ok({ ...HOUSE_SUMMARY, project }),
    'PUT /projects/house': capture(sent, ok(project)),
  });
  await page.goto('/projects');
  // Desde su tarjeta, sin abrirlo
  await page.getByRole('button', { name: 'Editar proyecto Remodelación casa' }).click();
  await expect(page.getByLabel('Estado')).toHaveValue('IN_PROGRESS');
  // Se ven los cinco, y los que quedaron atrás dicen por qué no se eligen
  const options = page.getByLabel('Estado').getByRole('option');
  await expect(options).toHaveText([
    'Idea (ya tiene pagos)',
    'Planificado (ya tiene pagos)',
    'En curso',
    'Terminado',
    'Cancelado',
  ]);
  await expect(options.nth(1)).toBeDisabled();
  await expect(options.nth(2)).toBeEnabled();
  await expectSound(page);
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(page.getByText('Cambios guardados.')).toBeVisible();
  expect(sent).toEqual([expect.objectContaining({ status: 'PLANNED' })]);
});

test('el más nuevo va primero, los terminados bajan, y se busca y se filtra', async ({ page }) => {
  const works = Array.from({ length: 30 }, (_, i) => ({
    project: named(`n-${i}`, `Obra ${i + 1}`),
  }));
  await signedIn(
    page,
    many([
      { project: named('old', 'Baño', { status: 'DONE', responsible: 'José' }) },
      { project: named('off', 'Piscina', { status: 'CANCELLED' }) },
      ...works,
      { project: named('new', 'Cumpleaños'), budget: 200, paid: 50 },
    ]),
  );
  await page.goto('/projects');
  const rows = list(page).getByRole('listitem');
  await expect(rows).toHaveCount(20);
  await expect(rows.first()).toContainText('Cumpleaños');
  await expect(rows.nth(1)).toContainText('Obra 30');
  await page.getByRole('button', { name: 'Ver más (13)' }).click();
  await expect(rows).toHaveCount(33);
  await expect(rows.nth(31)).toContainText('Terminados');
  await expect(rows.nth(31)).toContainText('Baño');
  await expect(rows.nth(32)).toContainText('Cancelados');
  await expect(rows.nth(30)).not.toContainText('Terminados');

  const search = page.getByRole('searchbox', { name: 'Buscar proyecto' });
  await search.fill('jose');
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText('Baño');
  await expect(page.getByRole('status').filter({ hasText: '1 proyecto' })).toBeVisible();
  await expectSound(page);
  await search.fill('nada parecido');
  await expect(rows).toHaveText('Ningún proyecto coincide. Prueba con otra palabra o estado.');
  await search.fill('');
  // Se volvió a empezar: otra vez los primeros
  await expect(rows).toHaveCount(20);
  const only = page.getByLabel('Mostrar');
  await expect(only.getByRole('option')).toHaveText([
    'Todos los estados (33)',
    'Idea (30)',
    'Planificado (0)',
    'En curso (1)',
    'Terminado (1)',
    'Cancelado (1)',
  ]);
  await only.selectOption({ label: 'En curso (1)' });
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText('Cumpleaños');
});

test('con los trabajos pagados y presupuesto de sobra, pregunta si ya terminó', async ({
  page,
}) => {
  const project = { ...DOOR, budgetTotal: 1500 };
  const hinge = { item: work('hinge', 'Bisagras', 400), paid: 400, status: 'PAID' };
  const base = { project, budget: 1500, paid: 400, remaining: 1100 };
  await signedIn(
    page,
    many([
      { ...base, unassignedItems: [hinge] },
      {
        ...{ ...base, project: named('half', 'A medias'), paid: 100 },
        unassignedItems: [{ ...hinge, paid: 100, status: 'PARTIAL' }],
      },
    ]),
  );
  await page.goto('/projects?project=door');
  await expect(status(page)).toHaveText('En curso');
  const ask = page.getByText('Ya pagaste todos los trabajos y quedan S/ 1,100.00');
  await expect(ask).toBeVisible();
  await expect(page.getByRole('button', { name: 'Marcar como terminado' })).toBeVisible();
  await expectSound(page);
  await page.goto('/projects?project=half');
  await expect(status(page)).toHaveText('En curso');
  await expect(ask).toHaveCount(0);
});

test('al crear uno con una búsqueda puesta, el nuevo se ve', async ({ page }, { project }) => {
  let all = [DOOR, HOUSE];
  const trip = named('trip', 'Viaje');
  await signedIn(page, {
    ...DATA,
    'GET /projects': (route) => ok(all)(route),
    'GET /projects/trip/summary': ok({ project: trip, ...EMPTY }),
    'POST /projects': (route) => {
      all = [...all, trip];
      return ok(trip, 201)(route);
    },
  });
  await page.goto('/projects');
  await page.getByRole('searchbox', { name: 'Buscar proyecto' }).fill('puerta');
  await expect(list(page).getByRole('listitem')).toHaveCount(1);
  await page.getByRole('button', { name: '+ Nuevo proyecto' }).click();
  await page.getByLabel('Nombre', { exact: true }).fill('Viaje');
  await page.getByLabel('Estado').selectOption('IDEA');
  await page.getByRole('button', { name: 'Crear proyecto' }).click();
  await expect(page).toHaveURL('/projects?project=trip');
  if (project.name !== 'escritorio') {
    await page.getByRole('link', { name: 'Todos los proyectos' }).click();
  }
  await expect(list(page).getByRole('listitem')).toHaveCount(3);
  await expect(list(page).getByRole('listitem').first()).toContainText('Viaje');
});

test('lo que no cuadra se avisa en rojo; una explicación, en verde', async ({ page }) => {
  const project = { ...DOOR, budgetTotal: 100 };
  await signedIn(
    page,
    many([
      {
        ...{ project, budget: 100, remaining: 100 },
        unassignedItems: [{ item: work('hinge', 'Bisagras', 300), paid: 0, status: 'PENDING' }],
      },
    ]),
  );
  await page.goto('/projects?project=door');
  const red = 'rgb(253, 238, 232)';
  const notice = page.locator('.notice').filter({ hasText: 'El proyecto costaría S/ 300.00' });
  await expect(notice).toHaveCSS('background-color', red);
  await expectSound(page);
  await page.getByRole('button', { name: 'Editar Bisagras' }).click();
  const share = page.getByRole('dialog').locator('.notice');
  await expect(share).toHaveCSS('background-color', red);
  await page.getByLabel(/^Presupuesto/).fill('80');
  await expect(share).toHaveCSS('background-color', 'rgb(228, 242, 236)');
  await page.getByRole('button', { name: 'Cancelar' }).click();
  await page.getByRole('button', { name: 'Pagar Bisagras' }).click();
  const outcome = page.getByRole('dialog').locator('.notice').last();
  await page.getByLabel(/^Monto/).fill('300');
  await expect(outcome).toHaveCSS('background-color', 'rgb(228, 242, 236)');
  await page.getByLabel(/^Monto/).fill('301');
  await expect(outcome).toHaveCSS('background-color', red);
});
