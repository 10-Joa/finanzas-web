import { Page, expect, test } from '@playwright/test';
import { Answer, WORKSPACE, expectSound, ok, problem, signedIn } from './support';

const CATEGORIES = [
  { id: 'food', name: 'Comida', kind: 'EXPENSE', archived: false },
  { id: 'out', name: 'Restaurantes', kind: 'EXPENSE', parentId: 'food', archived: false },
  { id: 'taxi', name: 'Transporte', kind: 'EXPENSE', archived: false },
  { id: 'wear', name: 'Ropa', kind: 'EXPENSE', archived: false },
  { id: 'fun', name: 'Salidas', kind: 'EXPENSE', archived: false },
  { id: 'gone', name: 'Antigua', kind: 'EXPENSE', archived: true },
  { id: 'pay', name: 'Sueldo', kind: 'INCOME', archived: false },
];
interface Limit {
  id: string;
  categoryId: string;
  month: string;
  limitAmount: number;
}
const limit = (categoryId: string, limitAmount: number, month = '2026-12'): Limit => ({
  ...{ id: `${categoryId}-${month}`, categoryId, limitAmount, month },
});

/** Un servidor pequeño: guarda los límites y da el gasto de diciembre. */
function server(limits: Limit[], more: Record<string, Answer> = {}) {
  const asked: string[] = [];
  const answers: Record<string, Answer> = {
    'GET /categories': ok(CATEGORIES),
    'GET /budgets': (route) => {
      const month = new URL(route.request().url()).searchParams.get('month');
      return ok(limits.filter((one) => one.month === month))(route);
    },
    'POST /budgets': (route) => {
      const body = route.request().postDataJSON() as Omit<Limit, 'id'>;
      asked.push(`${body.categoryId} ${body.month} ${body.limitAmount}`);
      const known = limits.findIndex(
        (one) => one.categoryId === body.categoryId && one.month === body.month,
      );
      if (known >= 0) limits.splice(known, 1);
      limits.push(limit(body.categoryId, body.limitAmount, body.month));
      return ok(limits.at(-1), 201)(route);
    },
    'DELETE /budgets/food-2026-12': (route) => {
      limits.splice(
        limits.findIndex(({ id }) => id === 'food-2026-12'),
        1,
      );
      return ok()(route);
    },
    'GET /reports/by-category': ok({
      rows: [
        { categoryId: 'food', name: 'Comida', amount: 200 },
        { categoryId: 'taxi', name: 'Transporte', amount: 120 },
        { categoryId: 'fun', name: 'Salidas', amount: 60 },
        { name: 'Pago de tarjetas', amount: 900 },
      ],
    }),
    'GET /reports/card-purchases-by-category': ok({
      rows: [
        { categoryId: 'out', name: 'Restaurantes', amount: 150 },
        { categoryId: 'fun', name: 'Salidas', amount: 25 },
      ],
    }),
    ...more,
  };
  return { answers, asked };
}
const limits = (page: Page) => page.getByRole('list', { name: 'Límites' }).getByRole('listitem');
const figure = (page: Page, label: string) =>
  page.getByRole('term').filter({ hasText: label }).locator('..');
const dialog = (page: Page) => page.getByRole('dialog');

test.beforeEach(({ page }) => page.clock.setFixedTime(new Date('2026-12-24T15:00:00Z')));

test('lo gastado cuenta la tarjeta y las subcategorías, y avisa al acercarse', async ({ page }) => {
  const { answers } = server([limit('food', 400), limit('taxi', 100), limit('wear', 50)]);
  await signedIn(page, answers);
  await page.goto('/reports');
  const menu = page.getByRole('link', { name: 'Presupuestos' });
  // En el celular está detrás de «Más»
  if ((page.viewportSize()?.width ?? 0) < 768) {
    await page.getByRole('link', { name: 'Más' }).click();
  }
  await menu.click();
  await expect(page).toHaveURL('/budgets');
  await expect(limits(page)).toHaveCount(3);
  await expect(limits(page).nth(0)).toContainText('Transporte');
  await expect(limits(page).nth(0)).toContainText('Te pasaste por S/ 20.00');
  await expect(limits(page).nth(1)).toContainText('S/ 350.00 de S/ 400.00');
  await expect(limits(page).nth(1)).toContainText('Quedan S/ 50.00: ya casi llegas');
  await expect(limits(page).nth(2)).toContainText('Quedan S/ 50.00, sin gastos');
  await expect(figure(page, 'Límite del mes')).toContainText('S/ 550.00');
  await expect(figure(page, 'Gastado')).toContainText('S/ 470.00');
  await expect(figure(page, 'Te queda')).toContainText('S/ 80.00');
  await expect(figure(page, 'Te queda')).toContainText('Para 8 días, contando hoy.');
  // El pago de la tarjeta no es un gasto sin límite: sus compras ya están
  const others = page.getByRole('region', { name: 'Gastos sin límite' });
  await expect(others.getByRole('listitem')).toHaveCount(1);
  await expect(others).toContainText('Salidas');
  await expect(others).toContainText('S/ 85.00');
  await expectSound(page);
});

test('con «al comprar» las compras con tarjeta no se cuentan dos veces', async ({ page }) => {
  const { answers } = server([limit('fun', 100)], {
    'GET /workspaces': ok([{ ...WORKSPACE, cardAccountingMode: 'ON_PURCHASE' }]),
  });
  await signedIn(page, answers);
  await page.goto('/budgets');
  await expect(limits(page)).toContainText('S/ 60.00 de S/ 100.00');
});

test('poner, cambiar, quitar y deshacer un límite', async ({ page }) => {
  const { answers, asked } = server([]);
  await signedIn(page, answers);
  await page.goto('/budgets');
  await expect(page.getByText('Aún no hay límites para este mes')).toBeVisible();
  await page.getByRole('button', { name: '+ Nuevo límite' }).click();
  // Ni las archivadas ni las de ingresos
  await expect(dialog(page).getByRole('option')).toHaveText([
    'Elige una categoría',
    'Comida',
    'Comida · Restaurantes',
    'Ropa',
    'Salidas',
    'Transporte',
    '+ Crear categoría…',
  ]);
  await dialog(page).getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog(page).getByText('Elige una categoría.')).toBeVisible();
  await expect(dialog(page).getByText('Escribe un monto como 1,500.00.')).toBeVisible();
  await expectSound(page);
  await dialog(page).getByLabel('Categoría').selectOption('Comida');
  await dialog(page).getByLabel('Límite del mes (PEN)').fill('1,000');
  await dialog(page).getByRole('button', { name: 'Guardar' }).click();
  await expect(limits(page)).toContainText('S/ 350.00 de S/ 1,000.00');

  await page.getByRole('button', { name: 'Cambiar el límite de Comida' }).click();
  await expect(dialog(page).getByLabel('Límite del mes (PEN)')).toBeFocused();
  await expect(dialog(page).getByLabel('Límite del mes (PEN)')).toHaveValue('1,000.00');
  await dialog(page).getByLabel('Límite del mes (PEN)').fill('0');
  await dialog(page).getByRole('button', { name: 'Guardar' }).click();
  await expect(limits(page)).toContainText('Te pasaste por S/ 350.00');

  await page.getByRole('button', { name: 'Quitar el límite de Comida' }).click();
  await expect(page.getByText('Aún no hay límites para este mes')).toBeVisible();
  await page.getByRole('button', { name: 'Deshacer' }).click();
  await expect(limits(page)).toHaveCount(1);

  await page.getByRole('button', { name: 'Poner límite a Salidas' }).click();
  await expect(dialog(page).getByLabel('Categoría')).toHaveValue('fun');
  await dialog(page).getByLabel('Límite del mes (PEN)').fill('90');
  await dialog(page).getByRole('button', { name: 'Guardar' }).click();
  await expect(limits(page)).toHaveCount(2);
  expect(asked).toEqual([
    'food 2026-12 1000',
    'food 2026-12 0',
    'food 2026-12 0',
    'fun 2026-12 90',
  ]);
});

test('una categoría nueva se crea al poner su límite, y no se repite si algo falla', async ({
  page,
}) => {
  const created: unknown[] = [];
  let fails = true;
  const { answers, asked } = server([limit('food', 400)]);
  const save = answers['POST /budgets'];
  await signedIn(page, {
    ...answers,
    'POST /categories': (route) => {
      created.push(route.request().postDataJSON());
      return ok({ id: 'gym', name: 'Gym', kind: 'EXPENSE', archived: false }, 201)(route);
    },
    'POST /budgets': (route) => (fails ? problem(500, 'INTERNAL_ERROR', 'x')(route) : save(route)),
  });
  await page.goto('/budgets');
  await page.getByRole('button', { name: '+ Nuevo límite' }).click();
  await expect(
    dialog(page).getByRole('link', { name: 'Ir a Categorías en Ajustes' }),
  ).toHaveAttribute('href', '/settings/categories');
  await dialog(page).getByLabel('Categoría', { exact: true }).selectOption('+ Crear categoría…');
  const name = dialog(page).getByLabel('Nombre de la nueva categoría');
  await dialog(page).getByLabel('Límite del mes (PEN)').fill('80');
  await dialog(page).getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog(page).getByText('Escribe el nombre de la categoría.')).toBeVisible();
  // Sin este aviso le cambiaría el límite a Comida
  await name.fill(' comida ');
  await expect(dialog(page).getByText('Esa categoría ya tiene un límite')).toBeVisible();
  await expectSound(page);
  await name.fill(' Gym ');
  await dialog(page).getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog(page).getByText('Algo falló en el servidor')).toBeVisible();
  await expect(dialog(page).getByLabel('Categoría', { exact: true })).toHaveValue('gym');
  fails = false;
  await dialog(page).getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog(page)).toHaveCount(0);
  expect(created).toEqual([{ name: 'Gym', kind: 'EXPENSE' }]);
  expect(asked).toEqual(['gym 2026-12 80']);
});

test('sin categorías se escribe directamente la primera', async ({ page }) => {
  const { answers } = server([], { 'GET /categories': ok([]) });
  await signedIn(page, answers);
  await page.goto('/budgets');
  await expect(page.getByText('Si aún no la tienes, la creas ahí mismo.')).toBeVisible();
  await page.getByRole('button', { name: '+ Nuevo límite' }).click();
  await expect(dialog(page).getByLabel('Nombre de la nueva categoría')).toBeFocused();
  await expect(dialog(page).getByRole('combobox')).toHaveCount(0);
});

test('copiar los del mes anterior: solo los que faltan', async ({ page }) => {
  const before = ['food', 'taxi', 'gone'].map((id, i) => limit(id, 100 * (i + 1), '2026-11'));
  const { answers, asked } = server([...before, limit('food', 400)]);
  await signedIn(page, answers);
  await page.goto('/budgets');
  const copy = page.getByRole('region', { name: 'En noviembre tenías 1 límite más' });
  await expect(copy).toContainText('Transporte S/ 200.00');
  await copy.getByRole('button', { name: 'Copiar los de noviembre' }).click();
  await expect(limits(page)).toHaveCount(2);
  await expect(copy).toHaveCount(0);
  expect(asked).toEqual(['taxi 2026-12 200']);
  // Cada mes tiene los suyos
  await page.getByRole('link', { name: 'Mes siguiente' }).click();
  await expect(page).toHaveURL('/budgets?month=2027-01');
  await expect(page.getByText('En diciembre tenías 2 límites')).toBeVisible();
  await expect(limits(page)).toHaveCount(0);
});

test('si falla al copiar lo dice, y quien solo consulta no ve botones', async ({ page }) => {
  const { answers } = server([limit('taxi', 100, '2026-11')], {
    'POST /budgets': problem(500, 'INTERNAL_ERROR', 'x'),
  });
  await signedIn(page, answers);
  await page.goto('/budgets');
  await page.getByRole('button', { name: 'Copiar los de noviembre' }).click();
  await expect(page.getByText('Algo falló en el servidor')).toBeVisible();

  const viewer = server([limit('taxi', 100), limit('wear', 5, '2026-11')], {
    'GET /workspaces': ok([{ ...WORKSPACE, role: 'VIEWER' }]),
  });
  await page.unrouteAll();
  await signedIn(page, viewer.answers);
  await page.goto('/budgets');
  await expect(limits(page)).toHaveCount(1);
  await expect(page.getByRole('main').getByRole('button')).toHaveCount(0);
});
