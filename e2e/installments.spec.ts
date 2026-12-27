import { Page, expect, test } from '@playwright/test';
import { Answer, WORKSPACE, expectSound, ok, problem, signedIn } from './support';

const ACCOUNT = { type: 'SAVINGS', currency: 'PEN', openingBalance: 0, archived: false };
const plan = (id: string, description: string, months: string[], paid = 0, more = {}) => ({
  id,
  description,
  cardAccountId: 'visa',
  principalAmount: 3400,
  pendingPrincipal: 3400 - 566.67 * paid,
  installmentsCount: months.length,
  interestType: 'NONE',
  firstDueDate: `${months[0]}-15`,
  status: paid === months.length ? 'DONE' : 'ACTIVE',
  installments: months.map((month, i) => ({
    number: i + 1,
    dueDate: `${month}-15`,
    estimatedAmount: i === 5 ? 566.65 : 566.67,
    status: i < paid ? 'PAID' : 'PENDING',
    ...(i < paid
      ? { actualAmount: 580, paymentTransactionId: `pago-${i + 1}`, paidSeparately: true }
      : {}),
  })),
  ...more,
});
const MONTHS = ['2026-11', '2026-12', '2027-01', '2027-02', '2027-03', '2027-04'];
const PHONE = plan('phone', 'Celular', MONTHS, 1);
const TRIP = plan('trip', 'Viaje', ['2027-01', '2027-02'], 0, {
  cardAccountId: 'amex',
  principalAmount: 200,
  pendingPrincipal: 200,
});

const DATA: Record<string, Answer> = {
  'GET /accounts': ok([
    { ...ACCOUNT, id: 'bank', name: 'Banco' },
    { ...ACCOUNT, id: 'usd', name: 'Ahorros', currency: 'USD' },
    { ...ACCOUNT, id: 'visa', name: 'Visa', type: 'CREDIT_CARD', dueDay: 5 },
    { ...ACCOUNT, id: 'amex', name: 'Amex', type: 'CREDIT_CARD', currency: 'USD', dueDay: 31 },
  ]),
  'GET /accounts/balances': ok([
    { accountId: 'bank', balance: 600 },
    { accountId: 'usd', balance: 500 },
    { accountId: 'visa', balance: -3000, debt: 3000 },
    { accountId: 'amex', balance: -200, debt: 200 },
  ]),
  'GET /categories': ok([{ id: 'tech', name: 'Tecnología', kind: 'EXPENSE', archived: false }]),
  'GET /exchange-rates': ok([
    { id: 'r', fromCurrency: 'USD', toCurrency: 'PEN', rate: 3.7, date: '2026-12-01' },
  ]),
  'GET /installment-plans': ok([TRIP, PHONE]),
};
const figure = (page: Page, label: string) => page.getByText(label, { exact: true }).locator('..');
const schedule = (page: Page) => page.getByRole('region', { name: /^Cronograma/ });
/** Guarda lo que se envía. */
const capture =
  (sent: unknown[], answer: Answer): Answer =>
  (route) => {
    sent.push(route.request().postDataJSON());
    return answer(route);
  };

test.beforeEach(({ page }) => page.clock.setFixedTime(new Date('2026-12-24T15:00:00Z')));

test('muestra cuánto falta, primero el plan que vence antes, y su cronograma', async ({ page }) => {
  await signedIn(page, DATA);
  await page.goto('/installments');
  await expect(figure(page, 'Debes en tarjetas')).toContainText('3,000.00');
  await expect(figure(page, 'Debes en tarjetas')).toContainText('200.00');
  await expect(figure(page, 'En cuotas')).toContainText('2,833.33');
  await expect(figure(page, 'Fuera de cuotas')).toContainText('166.67');
  await expect(figure(page, 'Por pagar este mes (aprox.)')).toContainText('566.67');
  await expect(figure(page, 'Por pagar este mes (aprox.)')).toContainText(
    'Incluye cuotas vencidas',
  );

  const plans = page.getByRole('link', { name: /pagadas/ });
  await expect(plans.first()).toContainText('1 de 6 pagadas');
  await expect(plans.first()).toHaveAttribute('aria-current', 'true');
  const rows = schedule(page).getByRole('listitem');
  await expect(rows).toHaveCount(6);
  await expect(rows.nth(0)).toContainText('Pagada');
  await expect(rows.nth(0)).toContainText('580.00');
  await expect(rows.nth(1)).toContainText('Vencida');
  await expect(rows.nth(2)).not.toContainText('Vencida');
  await expect(rows.nth(2)).toContainText('Pendiente');
  // Aquí no se paga: eso es en Cuentas
  await expect(page.getByRole('button', { name: /^Pagar/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Eliminar plan' })).toHaveCount(0);
  await expectSound(page);

  // El elegido va en la dirección: atrás vuelve al anterior
  await plans.nth(1).click();
  await expect(page).toHaveURL('/installments?plan=trip');
  await expect(schedule(page).getByRole('listitem')).toHaveCount(2);
  await expect(page.getByRole('button', { name: 'Eliminar plan' })).toBeVisible();
  await page.goBack();
  await expect(schedule(page).getByRole('listitem')).toHaveCount(6);
});

test('explica qué cuenta como egreso según el ajuste del espacio', async ({ page }) => {
  let cardAccountingMode = 'ON_PAYMENT';
  await signedIn(page, {
    ...DATA,
    'GET /workspaces': (route) => ok([{ ...WORKSPACE, cardAccountingMode }])(route),
  });
  await page.goto('/installments');
  const how = page.getByRole('region', { name: 'Cómo se registra' });
  await expect(how).toContainText('cuenta el pago de la tarjeta, no la compra ni cada cuota');
  await expect(how.getByRole('link', { name: 'Cuentas' })).toHaveAttribute('href', '/accounts');
  cardAccountingMode = 'ON_PURCHASE';
  await page.reload();
  await expect(how).toContainText('cuenta la compra entera');
});

test('marca una cuota como pagada: solo cambia su estado', async ({ page }) => {
  const sent: unknown[] = [];
  await signedIn(page, {
    ...DATA,
    'PUT /installment-plans/phone/installments/2/paid': capture(sent, ok(PHONE.installments[1])),
  });
  await page.goto('/installments');
  await page.getByRole('button', { name: 'Marcar pagada la cuota 2' }).click();
  const dialog = page.getByRole('dialog', { name: 'Cuota 2 de 6 pagada' });
  await expect(dialog).toContainText('No mueve dinero.');
  await expect(dialog.getByLabel('Desde')).toHaveCount(0);
  await expect(dialog.getByLabel(/Cuánto cobró el banco/)).toHaveValue('566.67');
  await expectSound(page);
  await dialog.getByLabel(/Cuánto cobró el banco/).fill('0');
  await dialog.getByRole('button', { name: 'Marcar como pagada' }).click();
  await expect(dialog).toBeVisible();
  expect(sent).toEqual([]);
  await dialog.getByLabel(/Cuánto cobró el banco/).fill('575');
  await dialog.getByRole('button', { name: 'Marcar como pagada' }).click();
  await expect(page.getByText('Cuota marcada como pagada.')).toBeVisible();
  expect(sent).toEqual([{ paid: true, actualAmount: 575 }]);
});

test('una cuota marcada vuelve a pendiente sin tocar ningún movimiento', async ({ page }) => {
  const sent: unknown[] = [];
  const marked = {
    ...PHONE,
    installments: PHONE.installments.map((one) =>
      one.number === 1 ? { ...one, paidSeparately: false } : one,
    ),
  };
  await signedIn(page, {
    ...DATA,
    'GET /installment-plans': ok([marked]),
    'PUT /installment-plans/phone/installments/1/paid': capture(sent, ok(PHONE.installments[1])),
  });
  await page.goto('/installments');
  await page.getByRole('button', { name: 'Marcar pendiente la cuota 1' }).click();
  await expect(page.getByRole('dialog')).toContainText('El pago de la tarjeta, si lo anotaste, no');
  expect(sent).toEqual([]);
  await page.getByRole('dialog').getByRole('button', { name: 'Volver a pendiente' }).click();
  await expect(page.getByText('La cuota vuelve a estar pendiente.')).toBeVisible();
  expect(sent).toEqual([{ paid: false }]);
});

/** Las cuentas y el pago de la Visa: debe 3,000, y 2,833.33 son de «Celular». */
async function payVisa(page: Page, more: Record<string, Answer> = {}, plans = [TRIP, PHONE]) {
  const sent: { path: string; body: unknown }[] = [];
  const note =
    (answer: Answer): Answer =>
    (route) => {
      const { pathname } = new URL(route.request().url());
      sent.push({
        path: pathname.replace('/api/v1', ''),
        body: route.request().postDataJSON() as unknown,
      });
      return answer(route);
    };
  await signedIn(page, {
    ...DATA,
    'GET /installment-plans': ok(plans),
    'GET /transactions': ok({ items: [] }),
    'GET /account-types': ok([]),
    'POST /transactions': note(ok({ id: 'pago' }, 201)),
    'PUT /installment-plans/phone/installments/2/paid': note(ok(PHONE.installments[1])),
    ...Object.fromEntries(Object.entries(more).map(([key, answer]) => [key, note(answer)])),
  });
  await page.goto('/accounts');
  await page.getByRole('button', { name: 'Pagar Visa' }).click();
  return { sent, dialog: page.getByRole('dialog', { name: 'Pagar Visa' }) };
}

test('al pagar la tarjeta se eligen sus cuotas: un solo movimiento', async ({ page }) => {
  const { sent, dialog } = await payVisa(page, {}, [TRIP, { ...PHONE, pendingPrincipal: 2900 }]);
  const group = dialog.getByRole('group', { name: '¿Qué cuotas entran en este pago?' });
  // Solo las de esta tarjeta que vencen hasta fin de mes
  await expect(group.getByRole('checkbox')).toHaveCount(1);
  await expect(group.getByRole('checkbox', { name: /Celular · cuota 2 de 6/ })).toBeChecked();
  await expect(group).toContainText('venció el 15 dic');
  await expect(group).toContainText('Además debes S/ 100.00 fuera de cuotas.');
  await expect(dialog.getByLabel('Monto')).toHaveValue('666.67');
  await expectSound(page);

  // Sin la cuota, solo lo demás; con el mes siguiente, también la de enero
  await group.getByRole('checkbox').uncheck();
  await expect(dialog.getByLabel('Monto')).toHaveValue('100.00');
  await group.getByRole('checkbox').check();
  await dialog.getByLabel('Monto').fill('590');
  await group.getByRole('checkbox').uncheck();
  await group.getByRole('checkbox').check();
  await expect(dialog.getByLabel('Monto')).toHaveValue('590');

  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByText('Movimiento guardado.')).toBeVisible();
  expect(sent.map(({ path }) => path)).toEqual([
    '/transactions',
    '/installment-plans/phone/installments/2/paid',
  ]);
  expect(sent[0].body).toMatchObject({ type: 'TRANSFER', amount: 590, toAccountId: 'visa' });
  expect(sent[1].body).toEqual({ paid: true, paymentTransactionId: 'pago' });
});

test('sin cuotas de este mes propone la siguiente, y un pago pendiente no marca ninguna', async ({
  page,
}) => {
  const later = { ...PHONE, ...plan('phone', 'Celular', MONTHS.slice(2)), pendingPrincipal: 3000 };
  const { sent, dialog } = await payVisa(page, {}, [later]);
  const boxes = dialog.getByRole('checkbox', { name: /Celular · cuota/ });
  await expect(boxes).toHaveCount(1);
  await expect(boxes).toBeChecked();
  await expect(dialog.getByLabel('Monto')).toHaveValue('566.67');
  await dialog.getByLabel('Pendiente (aún no pagado)').check();
  await expect(boxes).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByText('Movimiento guardado.')).toBeVisible();
  expect(sent.map(({ path }) => path)).toEqual(['/transactions']);
});

test('si una cuota no se pudo marcar, el pago no se repite', async ({ page }) => {
  const { sent, dialog } = await payVisa(page, {
    'PUT /installment-plans/phone/installments/2/paid': problem(500, 'INTERNAL_ERROR', 'Falló'),
  });
  await expect(dialog.getByLabel('Monto')).toHaveValue('733.34');
  await dialog.getByLabel('Monto').fill('590');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByText('Márcalas en Cuotas.')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(sent.filter(({ path }) => path === '/transactions')).toHaveLength(1);
});

test('una cuota con su propio pago se deshace borrándolo, y un plan se elimina preguntando', async ({
  page,
}) => {
  const asked: string[] = [];
  await signedIn(page, {
    ...DATA,
    'DELETE /transactions/pago-1': (route) => (asked.push('pago'), ok()(route)),
    'DELETE /installment-plans/trip': (route) => (asked.push('plan'), ok()(route)),
  });
  await page.goto('/installments');
  await page.getByRole('button', { name: 'Marcar pendiente la cuota 1' }).click();
  await expect(page.getByRole('dialog')).toContainText('el dinero, a tu cuenta');
  expect(asked).toEqual([]);
  await expectSound(page);
  await page.getByRole('button', { name: 'Deshacer pago' }).click();
  await expect(page.getByText('Pago deshecho.')).toBeVisible();

  await page.goto('/installments?plan=trip');
  await page.getByRole('button', { name: 'Eliminar plan' }).click();
  const dialog = page.getByRole('dialog', { name: '¿Eliminar este plan?' });
  await expect(dialog).toContainText('La compra, si la anotaste, se conserva');
  await dialog.getByRole('button', { name: 'Eliminar plan' }).click();
  await expect(page.getByText('Plan eliminado.')).toBeVisible();
  expect(asked).toEqual(['pago', 'plan']);
});

test('crea un plan: enseña la cuota antes de guardar', async ({ page }) => {
  const sent: unknown[] = [];
  await signedIn(page, {
    ...DATA,
    'POST /installment-plans': capture(sent, ok({ ...PHONE, id: 'new' }, 201)),
  });
  await page.goto('/installments');
  await page.getByRole('button', { name: '+ Nueva compra en cuotas' }).click();
  const dialog = page.getByRole('dialog', { name: 'Nueva compra en cuotas' });
  // El día de pago de la tarjeta, el mes que viene; cambia con la tarjeta mientras no se toque
  await expect(dialog.getByLabel('Primera cuota')).toHaveValue('2027-01-05');
  await dialog.getByLabel('Tarjeta', { exact: true }).selectOption('amex');
  await expect(dialog.getByLabel('Primera cuota')).toHaveValue('2027-01-31');
  await expect(dialog.getByLabel(/Tipo de cambio/)).toHaveValue('3.7');
  await dialog.getByLabel('Tarjeta', { exact: true }).selectOption('visa');
  await expect(dialog.getByLabel(/Tipo de cambio/)).toHaveCount(0);

  await dialog.getByLabel('Qué compraste').fill('Laptop');
  await dialog.getByLabel(/Monto total/).fill('3400');
  await dialog.getByLabel('N.º de cuotas').fill('6');
  await dialog.getByLabel('Categoría', { exact: true }).selectOption('tech');
  await expect(dialog.getByRole('status')).toContainText('566.67');
  await expect(dialog.getByRole('status')).toContainText('la última de S/ 566.65');
  await expect(dialog.getByRole('status')).toContainText('junio');
  await expectSound(page);

  // Con interés: la cuota del banco o la tasa, no las dos, y nunca menos que la compra
  await dialog.getByRole('radio', { name: 'Con interés' }).check();
  await dialog.getByLabel('Cuota aproximada').fill('500');
  await dialog.getByRole('button', { name: 'Crear plan' }).click();
  await expect(dialog.getByText(/No cubre la compra/)).toBeVisible();
  await dialog.getByLabel('Cuota aproximada').fill('600');
  await dialog.getByLabel(/tasa anual/).fill('24');
  await expect(dialog.getByText(/Deja solo uno/)).toBeVisible();
  await dialog.getByLabel('Cuota aproximada').fill('');
  await expectSound(page);
  await dialog.getByRole('button', { name: 'Crear plan' }).click();
  await expect(page.getByText('Plan creado.')).toBeVisible();
  await expect(page).toHaveURL('/installments?plan=new');
  expect(sent).toEqual([
    {
      description: 'Laptop',
      cardAccountId: 'visa',
      principalAmount: 3400,
      installmentsCount: 6,
      firstDueDate: '2027-01-05',
      interestType: 'RATE',
      annualRate: 0.24,
      registerPurchase: true,
      categoryId: 'tech',
      purchaseDate: '2026-12-24',
    },
  ]);
});

test('si la compra ya está anotada no pide categoría ni fecha', async ({ page }) => {
  const sent: unknown[] = [];
  await signedIn(page, {
    ...DATA,
    'POST /installment-plans': capture(sent, ok(PHONE, 201)),
  });
  await page.goto('/installments');
  await page.getByRole('button', { name: '+ Nueva compra en cuotas' }).click();
  await page.getByLabel('Qué compraste').fill('Cocina');
  await page.getByLabel(/Monto total/).fill('300');
  await page.getByLabel('N.º de cuotas').fill('3');
  await page.getByLabel('Anotar también la compra en la tarjeta').uncheck();
  await expect(page.getByLabel('Categoría', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Crear plan' }).click();
  await expect(page.getByText('Plan creado.')).toBeVisible();
  expect(sent[0]).toMatchObject({ registerPurchase: false });
  expect(sent[0]).not.toHaveProperty('categoryId');
});

test('sin tarjeta lleva a Cuentas, y quien solo mira no ve acciones', async ({ page }) => {
  let role = 'OWNER';
  let cards = false;
  await signedIn(page, {
    ...DATA,
    'GET /workspaces': (route) => ok([{ ...WORKSPACE, role }])(route),
    'GET /accounts': (route) =>
      cards ? DATA['GET /accounts'](route) : ok([{ ...ACCOUNT, id: 'bank', name: 'Banco' }])(route),
    'GET /installment-plans': (route) => ok(cards ? [PHONE] : [])(route),
  });
  await page.goto('/installments');
  await expect(page.getByRole('link', { name: 'Ir a Cuentas' })).toBeVisible();
  await expect(page.getByRole('button', { name: '+ Nueva compra en cuotas' })).toHaveCount(0);

  role = 'VIEWER';
  cards = true;
  await page.reload();
  await expect(schedule(page).getByRole('listitem')).toHaveCount(6);
  await expect(page.getByRole('button', { name: /Marcar|Nueva compra/ })).toHaveCount(0);
});

test('el Resumen avisa de las cuotas del mes y las vencidas', async ({ page }) => {
  const plans = ok([TRIP, plan('phone', 'Celular', MONTHS)]);
  await signedIn(page, { ...DATA, 'GET /installment-plans': plans });
  await page.goto('/summary');
  const due = page.getByRole('region', { name: 'Cuotas por pagar' });
  // La de noviembre sigue sin pagar: también sale en diciembre
  await expect(due.getByRole('listitem')).toHaveCount(2);
  await expect(due.getByRole('listitem').first()).toContainText('Cuota 1 de 6 · venció el');
  await expectSound(page);

  // En otro mes, solo las suyas
  await page.goto('/summary?month=2027-01');
  await expect(due.getByRole('listitem')).toHaveCount(2);
  await expect(due).toContainText('Cuota 3 de 6 · vence el');
  await expect(due).not.toContainText('venció');
  await due.getByRole('link', { name: 'Celular' }).first().click();
  await expect(page).toHaveURL('/installments?plan=phone');
});

test('una cuota que ya se había marcado desde otro equipo no da error', async ({ page }) => {
  await signedIn(page, {
    ...DATA,
    'PUT /installment-plans/phone/installments/2/paid': problem(
      409,
      'INSTALLMENT_ALREADY_PAID',
      'La cuota ya está pagada',
    ),
  });
  await page.goto('/installments');
  await page.getByRole('button', { name: 'Marcar pagada la cuota 2' }).click();
  await page.getByRole('button', { name: 'Marcar como pagada', exact: true }).click();
  await expect(page.getByText('Esa cuota ya estaba pagada.')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});
