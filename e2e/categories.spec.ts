import { expect, test } from '@playwright/test';
import { WORKSPACE, expectSound, ok, problem, signedIn } from './support';

const EXPENSE = { kind: 'EXPENSE', archived: false };
const CATEGORIES = [
  { ...EXPENSE, id: 'k-1', name: 'Comida' },
  { ...EXPENSE, id: 'k-2', name: 'Delivery', parentId: 'k-1' },
  { ...EXPENSE, id: 'k-3', name: 'Transporte' },
  { ...EXPENSE, id: 'k-4', name: 'Viajes', archived: true },
  { ...EXPENSE, id: 'k-5', name: 'Sueldo', kind: 'INCOME' },
];
const DATA = { 'GET /categories': ok(CATEGORIES) };

test('se llega desde Ajustes y separa egresos de ingresos', async ({ page }) => {
  await signedIn(page, DATA);
  await page.goto('/settings');
  await page.getByRole('link', { name: 'Ver categorías' }).click();
  await expect(page).toHaveURL('/settings/categories');
  await expect(page.getByRole('button', { name: 'Editar Delivery' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Editar Sueldo' })).toHaveCount(0);
  await expectSound(page);
  await page.getByRole('radio', { name: 'Ingresos' }).check();
  await expect(page.getByRole('button', { name: 'Editar Sueldo' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Editar Comida' })).toHaveCount(0);
});

test('crear una subcategoría', async ({ page }) => {
  await signedIn(page, { ...DATA, 'POST /categories': ok({}, 201) });
  await page.goto('/settings/categories');
  await page.getByRole('button', { name: 'Añadir subcategoría a Transporte' }).click();
  await expect(page.getByLabel('Dentro de')).toHaveValue('k-3');
  await page.getByLabel('Nombre').fill('Taxi');
  await expectSound(page);
  const request = page.waitForRequest(
    (r) => r.method() === 'POST' && r.url().endsWith('/categories'),
  );
  await page.getByRole('button', { name: 'Crear categoría' }).click();
  expect((await request).postDataJSON()).toEqual({
    name: 'Taxi',
    kind: 'EXPENSE',
    parentId: 'k-3',
  });
  await expect(page.getByText('«Taxi» está lista.')).toBeVisible();
});

test('con el nombre de una archivada ofrece reactivarla', async ({ page }) => {
  await signedIn(page, {
    ...DATA,
    'POST /categories': problem(422, 'CATEGORY_NAME_TAKEN', 'Ya existe'),
    'POST /categories/k-4/restore': ok({}),
  });
  await page.goto('/settings/categories');
  await page.getByRole('button', { name: '+ Nueva categoría' }).click();
  await page.getByLabel('Nombre').fill('viajes');
  await page.getByRole('button', { name: 'Crear categoría' }).click();
  await page.getByRole('button', { name: 'Reactivarla' }).click();
  await expect(page.getByText('«Viajes» vuelve a estar activa.')).toBeVisible();
});

test('renombrar y eliminar', async ({ page }) => {
  await signedIn(page, {
    ...DATA,
    'PUT /categories/k-2': ok({}),
    'DELETE /categories/k-1': ok(),
  });
  await page.goto('/settings/categories');
  await page.getByRole('button', { name: 'Editar Delivery' }).click();
  await page.getByLabel('Nombre').fill('Pedidos');
  const request = page.waitForRequest((r) => r.method() === 'PUT');
  await page.getByRole('button', { name: 'Guardar' }).click();
  expect((await request).postDataJSON()).toEqual({
    name: 'Pedidos',
    kind: 'EXPENSE',
    parentId: 'k-1',
  });
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await page.getByRole('button', { name: 'Editar Comida' }).click();
  await expect(page.getByLabel('Nombre')).toHaveValue('Comida');
  // Tiene subcategorías: no puede ir dentro de otra
  await expect(page.getByLabel('Dentro de')).toHaveCount(0);
  await page.getByRole('button', { name: 'Eliminar' }).click();
  await expect(page.getByText('También se eliminan sus subcategorías.')).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Eliminar' }).click();
  await expect(page.getByText('Eliminaste «Comida».')).toBeVisible();
});

test('quien solo consulta no puede cambiarlas', async ({ page }) => {
  await signedIn(page, { ...DATA, 'GET /workspaces': ok([{ ...WORKSPACE, role: 'VIEWER' }]) });
  await page.goto('/settings/categories');
  await expect(page.getByText('Delivery')).toBeVisible();
  await expect(page.getByRole('main').getByRole('button')).toHaveCount(0);
});
