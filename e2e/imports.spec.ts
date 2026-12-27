import { readFileSync } from 'node:fs';
import { Page, expect, test } from '@playwright/test';
import { Answer, WORKSPACE, expectSound, ok, problem, signedIn } from './support';

const BATCH = {
  ...{ id: 'i-1', fileName: 'banco.csv', status: 'PREVIEWED' },
  ...{ totalRows: 4, okRows: 2, duplicateRows: 1, errorRows: 1 },
};
const row = (index: number, status: string, note: string, error?: string) => ({
  ...{ index, status, error },
  data: { date: '20/12/2026', amount: '-35.50', account: 'BCP', category: 'Comida', note },
});
const ROWS = [
  row(1, 'OK', 'Pan'),
  row(2, 'DUPLICATE', 'Netflix'),
  row(3, 'ERROR', 'Taxi', 'La cuenta «BCP» no existe'),
  row(4, 'OK', 'Cine'),
];
const FILE = { name: 'banco.csv', mimeType: 'text/csv', buffer: Buffer.from('fecha,monto,cuenta') };

/** Un lote que cambia de estado, como en el servidor. */
function server(more: Record<string, Answer> = {}, batch: Record<string, unknown> = {}) {
  let now: Record<string, unknown> = { ...BATCH, ...batch };
  const calls: string[] = [];
  const answers: Record<string, Answer> = {
    'POST /imports': (route) => {
      calls.push(route.request().postDataBuffer()?.toString() ?? '');
      return ok(now, 201)(route);
    },
    'GET /imports/i-1': (route) => ok({ batch: now, rows: ROWS })(route),
    'POST /imports/i-1/confirm': (route) => {
      calls.push('confirm');
      now = { ...now, status: 'CONFIRMED' };
      return ok(now)(route);
    },
    'DELETE /imports/i-1': (route) => {
      calls.push('undo');
      now = { ...now, status: 'UNDONE' };
      return ok()(route);
    },
    ...more,
  };
  return { answers, calls };
}
const rows = (page: Page) =>
  page.getByRole('list', { name: 'Filas del archivo' }).getByRole('listitem');
const pick = (page: Page) => page.locator('input[type=file]').setInputFiles(FILE);
const confirm = (page: Page) => page.getByRole('button', { name: 'Importar 2 movimientos' });

test('elegir, revisar, importar y deshacer', async ({ page }) => {
  const { answers, calls } = server();
  await signedIn(page, answers);
  await page.goto('/settings');
  await page.getByRole('link', { name: 'Importar un archivo' }).click();
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByRole('button', { name: 'Elegir archivo' }).click(),
  ]);
  await chooser.setFiles(FILE);
  await expect(page).toHaveURL('/settings/import?batch=i-1');
  expect(calls[0]).toContain('filename="banco.csv"');
  await expect(rows(page)).toHaveCount(4);
  await expect(rows(page).nth(1)).toContainText('Repetido: ya lo tienes');
  await expect(rows(page).nth(2)).toContainText('La cuenta «BCP» no existe');
  await expectSound(page);
  await page.getByRole('radio', { name: 'Con error (1)' }).check();
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page)).toContainText('N.º 3 · 20/12/2026 · BCP · Comida');
  // La dirección guarda el lote: al recargar sigue ahí
  await page.reload();
  await confirm(page).click();
  await expect(page.getByRole('heading', { name: 'Se importaron 2 movimientos' })).toBeVisible();
  await expect(page.getByText('algo cambió desde')).toHaveCount(0);
  await expectSound(page);
  await page.getByRole('button', { name: 'Deshacer importación' }).click();
  await expect(page.getByRole('dialog')).toContainText('Se eliminarán 2 movimientos');
  await page.getByRole('dialog').getByRole('button', { name: 'Deshacer importación' }).click();
  await expect(page.getByRole('heading', { name: 'Esta importación se deshizo' })).toBeVisible();
  await expect(rows(page)).toHaveCount(0);
  expect(calls.slice(1)).toEqual(['confirm', 'undo']);
});

test('si al confirmar entran menos, lo dice', async ({ page }) => {
  let done = false;
  const after = { ...BATCH, status: 'CONFIRMED', okRows: 1, errorRows: 2 };
  const { answers } = server({
    'GET /imports/i-1': (route) => ok({ batch: done ? after : BATCH, rows: ROWS })(route),
    'POST /imports/i-1/confirm': (route) => {
      done = true;
      return ok(after)(route);
    },
  });
  await signedIn(page, answers);
  await page.goto('/settings/import?batch=i-1');
  await confirm(page).click();
  await expect(page.getByRole('heading', { name: 'Se importó 1 movimiento' })).toBeVisible();
  await expect(page.getByText('1 movimiento no se importó: algo cambió')).toBeVisible();
});

test('sin respuesta al confirmar se mira si llegó a importarse', async ({ page }) => {
  let done = false;
  const { answers } = server({
    'GET /imports/i-1': (route) =>
      ok({ batch: { ...BATCH, status: done ? 'CONFIRMED' : 'PREVIEWED' }, rows: ROWS })(route),
    'POST /imports/i-1/confirm': (route) => {
      done = true;
      return route.abort();
    },
  });
  await signedIn(page, answers);
  await page.goto('/settings/import?batch=i-1');
  await confirm(page).click();
  await expect(page.getByRole('heading', { name: 'Se importaron 2 movimientos' })).toBeVisible();
});

test('un archivo que no sirve, uno muy grande y otro intento', async ({ page }) => {
  const { answers, calls } = server({
    'POST /imports': problem(400, 'VALIDATION_ERROR', 'Falta la columna «cuenta»'),
  });
  await signedIn(page, answers);
  await page.goto('/settings/import');
  await pick(page);
  await expect(page.getByText('Falta la columna «cuenta»')).toBeVisible();
  await page
    .locator('input[type=file]')
    .setInputFiles({ ...FILE, buffer: Buffer.alloc(10 * 1024 * 1024 + 1) });
  await expect(page.getByText('El archivo pasa de 10 MB')).toBeVisible();
  await expect(page).toHaveURL('/settings/import');
  expect(calls).toEqual([]);
});

test('sin nada que importar no hay botón, y al elegir otro se descarta', async ({ page }) => {
  const { answers, calls } = server({}, { okRows: 0 });
  await signedIn(page, answers);
  await page.goto('/settings/import?batch=i-1');
  await expect(page.getByText('No hay nada que importar.')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Importar/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Elegir otro archivo' }).click();
  await expect(page).toHaveURL('/settings/import');
  await expect(page.getByRole('button', { name: 'Elegir archivo' })).toBeVisible();
  expect(calls).toEqual(['undo']);
});

test('un archivo largo se ve por partes, y uno que no existe lo dice', async ({ page }) => {
  const many = Array.from({ length: 120 }, (_, i) => row(i + 1, 'OK', `Fila ${i + 1}`));
  const { answers } = server({
    'GET /imports/i-1': ok({ batch: { ...BATCH, okRows: 120 }, rows: many }),
    'GET /imports/otro': problem(404, 'NOT_FOUND', 'El lote de importación no existe'),
  });
  await signedIn(page, answers);
  await page.goto('/settings/import?batch=i-1');
  await expect(rows(page)).toHaveCount(50);
  await page.getByRole('button', { name: 'Ver más (70)' }).click();
  await expect(rows(page)).toHaveCount(100);
  await page.goto('/settings/import?batch=otro');
  await expect(page.getByText('El lote de importación no existe')).toBeVisible();
  await page.getByRole('link', { name: 'Elegir otro archivo' }).click();
  await expect(page.getByRole('button', { name: 'Elegir archivo' })).toBeVisible();
});

test('el ejemplo usa sus cuentas, y quien solo consulta no importa', async ({ page }) => {
  const account = { id: 'a', name: 'Interbank', type: 'SAVINGS', currency: 'PEN', archived: false };
  const { answers } = server({ 'GET /accounts': ok([account]) });
  await signedIn(page, answers);
  await page.goto('/settings/import');
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Descargar un ejemplo' }).click(),
  ]);
  const csv = readFileSync(await file.path(), 'utf8');
  expect(csv.startsWith('\ufefffecha,tipo,monto,cuenta,categoría,nota')).toBe(true);
  expect(csv).toContain('Interbank');

  await page.unrouteAll();
  await signedIn(page, { 'GET /workspaces': ok([{ ...WORKSPACE, role: 'VIEWER' }]) });
  await page.goto('/settings');
  await expect(page.getByRole('heading', { name: 'Categorías' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Importar movimientos' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Historial de cambios' })).toHaveCount(0);
  for (const path of ['import', 'history']) {
    await page.goto(`/settings/${path}`);
    await expect(page).toHaveURL('/summary');
  }
});
