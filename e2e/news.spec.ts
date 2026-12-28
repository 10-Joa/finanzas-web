import { expect, test } from '@playwright/test';
import { PERSON, WORKSPACE, expectSound, ok, problem, signedIn } from './support';

const change = (id: number, name: string, userId = 'p-2') => ({
  id,
  at: '2026-12-24T15:00:00Z',
  userId,
  userName: 'Beto',
  entity: 'account',
  entityId: `a-${id}`,
  action: 'CREATE',
  changes: { name: { after: name } },
});
const BELL = /^Novedades/;

test('avisa de lo que cambian los demás, lo enseña y deja de avisar', async ({ page }) => {
  let items = [change(1, 'Banco')];
  await signedIn(page, { 'GET /audit-log': (route) => ok({ items })(route) });
  const phone = (page.viewportSize()?.width ?? 0) < 768;
  const more = page.getByRole('link', { name: /^Más/ });
  const bell = page.getByRole('button', { name: BELL }).filter({ visible: true });
  const goToBell = async () => {
    if (phone) await more.click();
  };

  // La primera vez en este navegador, lo que ya estaba no es nuevo
  await page.goto('/summary');
  if (phone) await expect(more).toHaveAccessibleName('Más');
  await goToBell();
  await expect(bell).toHaveAccessibleName('Novedades');

  // Beto crea dos cuentas y Ana una: solo cuentan las de Beto
  items = [change(4, 'Mía', PERSON.id), change(3, 'Efectivo'), change(2, 'Ahorro'), ...items];
  await page.goto('/summary');
  if (phone) await expect(more).toHaveAccessibleName(/con novedades/);
  await goToBell();
  await expect(bell).toHaveAccessibleName(/2 sin ver/);
  await expectSound(page);

  await bell.click();
  const dialog = page.getByRole('dialog', { name: 'Novedades' });
  await expect(dialog.getByRole('listitem')).toHaveCount(4);
  await expect(dialog.getByRole('listitem').nth(1)).toContainText('Beto creó la cuenta «Efectivo»');
  await expect(dialog.getByText('Nuevo', { exact: true })).toHaveCount(2);
  await expectSound(page);
  await page.keyboard.press('Escape');
  await expect(bell).toHaveAccessibleName('Novedades');
  await page.reload();
  await expect(bell).toHaveAccessibleName('Novedades');

  await bell.click();
  await expect(dialog.getByText('Nuevo', { exact: true })).toHaveCount(0);
  await dialog.getByRole('link', { name: 'Ver todo el historial' }).click();
  await expect(page).toHaveURL('/settings/history');
  await expect(dialog).toHaveCount(0);
});

test('avisa de los otros espacios propios, sin mezclarlos', async ({ page }) => {
  const [home, shared, broken] = [
    { ...WORKSPACE, id: 'w-2', name: 'Casa' },
    { ...WORKSPACE, id: 'w-3', name: 'Oficina', role: 'EDITOR' },
    { ...WORKSPACE, id: 'w-4', name: 'Viaje' },
  ];
  const items: Record<string, unknown[]> = { 'w-1': [], 'w-2': [change(1, 'Banco')] };
  const asked = new Set<string>();
  await signedIn(page, {
    'GET /workspaces': ok([WORKSPACE, home, shared, broken]),
    'GET /workspaces/w-2/members': ok([]),
    'GET /audit-log': (route) => {
      const id = route.request().headers()['x-workspace-id'];
      asked.add(id);
      return id in items
        ? ok({ items: items[id] })(route)
        : problem(500, 'INTERNAL_ERROR', 'Algo falló')(route);
    },
  });
  const phone = (page.viewportSize()?.width ?? 0) < 768;
  const more = page.getByRole('link', { name: /^Más/ });
  const switcher = page.getByRole('button', { name: /^Espacio:/ }).filter({ visible: true });
  const known = () => page.evaluate(() => localStorage.getItem('finanzas.news.p-1.w-2'));

  // La primera vez, lo que ya estaba no es nuevo. Lo propio tampoco
  await page.goto('/more');
  await expect.poll(known).toBe('1');
  await expect(switcher.first()).toHaveAccessibleName('Espacio: Mis finanzas. Cambiar');
  items['w-2'] = [change(2, 'Mía', PERSON.id), ...items['w-2']];
  const answered = page.waitForResponse(
    (response) => response.request().headers()['x-workspace-id'] === 'w-2',
  );
  await page.reload();
  await answered;
  await expect(switcher.first()).toHaveAccessibleName('Espacio: Mis finanzas. Cambiar');

  items['w-2'] = [change(3, 'Ahorro'), ...items['w-2']];
  await page.reload();
  await expect(switcher.first()).toHaveAccessibleName(/hay novedades en otro espacio/);
  await expect(switcher.first().locator('.dot')).toBeVisible();
  if (phone) await expect(more).toHaveAccessibleName(/con novedades/);
  // La campana es solo de este espacio
  await expect(page.getByRole('main').getByRole('button', { name: BELL })).toHaveAccessibleName(
    'Novedades',
  );
  await expectSound(page);

  await switcher.first().click();
  const dialog = page.getByRole('dialog', { name: 'Tus espacios' });
  await expect(dialog.getByText('Con novedades')).toHaveCount(1);
  await expect(dialog.getByRole('listitem').filter({ hasText: 'Casa' })).toContainText(
    'Con novedades',
  );
  await expectSound(page);

  // Al mirarlas allí se deja de avisar también desde el primero
  await dialog.getByRole('button', { name: 'Cambiar a Casa' }).click();
  await expect(dialog).toHaveCount(0);
  await page.goto('/more');
  const bell = page.getByRole('main').getByRole('button', { name: BELL });
  await expect(bell).toHaveAccessibleName(/1 sin ver/);
  await bell.click();
  await expect(page.getByText('Beto creó la cuenta «Ahorro»')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(bell).toHaveAccessibleName('Novedades');
  await switcher.first().click();
  await dialog.getByRole('button', { name: 'Cambiar a Mis finanzas' }).click();
  await expect(dialog).toHaveCount(0);
  await expect.poll(known).toBe('3');
  await page.goto('/more');
  await expect(switcher.first()).toHaveAccessibleName('Espacio: Mis finanzas. Cambiar');
  // El que no es suyo no se pregunta: el servidor diría que no
  expect([...asked].sort()).toEqual(['w-1', 'w-2', 'w-4']);
});

test('van por día, con su monto, y el historial siempre a mano', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-26T18:00:00Z'));
  const expense = {
    ...change(40, ''),
    at: '2026-12-26T15:05:00Z',
    entity: 'transaction',
    changes: {
      ...{ type: { after: 'EXPENSE' }, note: { after: 'Almuerzo' } },
      ...{ amount: { after: 20 }, currency: { after: 'PEN' } },
    },
  };
  const at = (id: number, date: string) => ({ ...change(id, `Cuenta ${id}`), at: date });
  const old = Array.from({ length: 12 }, (_, n) => at(20 - n, '2026-12-20T15:00:00Z'));
  const items = [expense, at(39, '2026-12-25T15:00:00Z'), ...old, at(1, '2025-12-25T15:00:00Z')];
  await page.addInitScript(() => {
    localStorage.setItem('finanzas.news.p-1.w-1', '39');
  });
  await signedIn(page, { 'GET /audit-log': ok({ items }) });
  await page.goto('/more');
  await page.getByRole('main').getByRole('button', { name: BELL }).click();
  const dialog = page.getByRole('dialog', { name: 'Novedades' });
  await expect(dialog.getByRole('heading', { level: 3 })).toHaveText([
    ...['Hoy', 'Ayer', '20 dic', '25 dic 2025'],
  ]);
  const today = dialog.getByRole('region', { name: 'Hoy' });
  await expect(today).toContainText('10:05');
  await expect(today).toContainText('S/ 20.00');
  await expect(dialog.getByText('1 nueva', { exact: true })).toBeVisible();
  // La lista no cabe, pero el botón sí se ve sin bajar
  await expect(dialog.getByRole('link', { name: 'Ver todo el historial' })).toBeInViewport({
    ratio: 1,
  });
  await expectSound(page);
});

test('al cambiar de página vuelve a preguntar, como mucho una vez por minuto', async ({ page }) => {
  let asked = 0;
  await page.clock.install();
  await signedIn(page, {
    'GET /audit-log': (route) => {
      asked++;
      return ok({ items: [change(1, 'Banco')] })(route);
    },
  });
  await page.goto('/more');
  await expect.poll(() => asked).toBe(1);
  const link = page.getByRole('main').getByRole('link', { name: 'Reportes' });
  await link.click();
  await expect(page).toHaveURL('/reports');
  await page.goBack();
  await expect(page).toHaveURL('/more');
  expect(asked).toBe(1);
  await page.clock.fastForward(61_000);
  await link.click();
  await expect.poll(() => asked).toBe(2);
});

test('más de nueve se resumen, y sin cambios se dice', async ({ page }) => {
  let items = [change(1, 'Banco')];
  await signedIn(page, { 'GET /audit-log': (route) => ok({ items })(route) });
  await page.goto('/more');
  const bell = page.getByRole('main').getByRole('button', { name: BELL });
  await expect(bell).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => Object.keys(localStorage).some((k) => k.includes('news'))))
    .toBe(true);
  items = Array.from({ length: 12 }, (_, n) => change(20 - n, `Cuenta ${n}`));
  await page.reload();
  await expect(bell).toHaveAccessibleName(/9\+ sin ver/);
  items = [];
  await bell.click();
  await expect(page.getByText('Todavía no hay cambios en este espacio.')).toBeVisible();
});

test('quien no es dueño no ve el historial, así que tampoco las novedades', async ({ page }) => {
  let asked = 0;
  await signedIn(page, {
    'GET /workspaces': ok([{ ...WORKSPACE, role: 'EDITOR' }]),
    'GET /audit-log': (route) => {
      asked++;
      return problem(403, 'ROLE_INSUFFICIENT', 'No tienes permiso')(route);
    },
  });
  await page.goto('/more');
  await expect(page.getByRole('heading', { name: 'Más' })).toBeVisible();
  await expect(page.getByRole('button', { name: BELL })).toHaveCount(0);
  expect(asked).toBe(0);
});

test('si no se pueden traer, el resto sigue y al abrirlas se dice', async ({ page }) => {
  await signedIn(page, { 'GET /audit-log': problem(500, 'INTERNAL_ERROR', 'Algo falló') });
  await page.goto('/more');
  await page.getByRole('main').getByRole('button', { name: BELL }).click();
  const dialog = page.getByRole('dialog', { name: 'Novedades' });
  await expect(dialog.getByRole('button', { name: 'Reintentar' })).toBeVisible();
});

test('con el menú oculto, el botón para mostrarlo dice si hay novedades', async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) < 768, 'No tiene menú lateral');
  let items = [change(1, 'Banco')];
  await signedIn(page, { 'GET /audit-log': (route) => ok({ items })(route) });
  await page.goto('/summary');
  await page.getByRole('button', { name: 'Ocultar menú' }).click();
  const show = page.getByRole('button', { name: /^Mostrar menú/ });
  await expect(show).toHaveAccessibleName('Mostrar menú');
  items = [change(2, 'Ahorro'), ...items];
  await page.reload();
  await expect(show).toHaveAccessibleName(/con novedades/);
  await expect(show.locator('.dot')).toBeVisible();
});
