import { Page, expect, test } from '@playwright/test';
import { Answer, expectSound, ok, problem, signedIn } from './support';

const entry = (
  id: number,
  at: string,
  entity: string,
  action: string,
  changes = {},
  more = {},
) => ({
  ...{ id, at, entity, action, changes, userId: 'p-1' },
  ...more,
});
const ENTRIES = [
  entry(5, '2026-12-24T15:05:00Z', 'account', 'UPDATE', {
    name: { before: 'BCP', after: 'BCP sueldo' },
    closingDay: { before: 5 },
  }),
  entry(
    4,
    '2026-12-24T14:00:00Z',
    'transaction',
    'CREATE',
    {
      ...{ type: { after: 'EXPENSE' }, amount: { after: 35.5 }, accountId: { after: 'a-1' } },
      ...{ note: { after: 'Mercado' }, secreto: { after: 'zz' } },
    },
    { userId: 'p-2' },
  ),
  entry(
    3,
    '2026-12-23T14:00:00Z',
    'import',
    'CONFIRM',
    { fileName: { after: 'banco.csv' }, transactions: { after: 12 } },
    { entityId: 'i-1' },
  ),
];
const OLDER = entry(2, '2026-12-01T14:00:00Z', 'goal', 'CREATE', { name: { after: 'Viaje' } });
const asked: string[] = [];
const audit: Answer = (route) => {
  const query = new URL(route.request().url()).searchParams;
  // La campana del menú también pregunta, por los 20 últimos
  if (query.get('limit') !== '20') asked.push([query.get('entity'), query.get('cursor')].join('|'));
  return query.get('cursor')
    ? ok({ items: [OLDER] })(route)
    : ok({
        items: ENTRIES.filter(({ entity }) => [entity, null].includes(query.get('entity'))),
        ...(query.has('entity') ? {} : { nextCursor: 'c-2' }),
      })(route);
};
const DATA: Record<string, Answer> = {
  'GET /audit-log': audit,
  'GET /accounts': ok([
    { id: 'a-1', name: 'Efectivo', type: 'CASH', currency: 'PEN', archived: false },
  ]),
  'GET /workspaces/w-1/members': ok([
    { userId: 'p-1', name: 'Ana', email: 'ana@correo.com', role: 'OWNER' },
    { userId: 'p-2', name: 'Luis', email: 'luis@correo.com', role: 'EDITOR' },
  ]),
};
const items = (page: Page) => page.getByRole('main').getByRole('listitem');

test.use({ timezoneId: 'America/Lima' });
test.beforeEach(async ({ page }) => {
  asked.length = 0;
  await page.clock.setFixedTime(new Date('2026-12-24T16:00:00Z'));
});

test('quién hizo qué, por día, con su detalle y los más antiguos', async ({ page }) => {
  await signedIn(page, DATA);
  await page.goto('/settings');
  await page.getByRole('link', { name: 'Ver el historial' }).click();
  await expect(items(page)).toHaveCount(3);
  const today = page.getByRole('region', { name: '24 de diciembre de 2026' });
  await expect(today.getByRole('listitem')).toHaveCount(2);
  await expect(today).toContainText('Ana cambió la cuenta «BCP sueldo»');
  await expect(today).toContainText('10:05');
  await expect(today).toContainText('Luis anotó un egreso: «Mercado»');
  // Lo que se corrigió se ve sin abrir nada
  await expect(today.getByRole('definition').first()).toHaveText('BCP → BCP sueldo');
  await expect(today.getByRole('definition').nth(1)).toHaveText('5 → Vacío');
  await expect(today.getByText('S/ 35.50')).toBeHidden();
  await today.getByText('Ver el detalle').click();
  await expect(today.getByText('S/ 35.50')).toBeVisible();
  await expect(today).not.toContainText('secreto');
  // De la importación la frase ya lo dice todo
  await expect(page.getByText('Ver el detalle')).toHaveCount(1);
  await expect(page.getByRole('link', { name: 'Ver la importación' })).toHaveAttribute(
    'href',
    '/settings/import?batch=i-1',
  );
  await expectSound(page);
  await page.getByRole('button', { name: 'Ver más antiguos' }).click();
  await expect(items(page)).toHaveCount(4);
  await expect(items(page).last()).toContainText('Ana creó la meta «Viaje»');
  await expect(page.getByRole('button', { name: 'Ver más antiguos' })).toHaveCount(0);
  expect(asked).toEqual(['|', '|c-2']);
});

test('se filtra por lo que cambió, y uno inventado es como ninguno', async ({ page }) => {
  await signedIn(page, DATA);
  await page.goto('/settings/history?entity=inventado');
  await expect(items(page)).toHaveCount(3);
  await page.getByLabel('Qué cambios ver').selectOption('Importaciones');
  await expect(page).toHaveURL('/settings/history?entity=import');
  await expect(items(page)).toHaveCount(1);
  await expect(items(page)).toContainText('Ana importó 12 movimientos de «banco.csv»');
  await page.getByLabel('Qué cambios ver').selectOption('Metas');
  await expect(page.getByText('No hay cambios de este tipo.')).toBeVisible();
  expect(asked).toEqual(['|', 'import|', 'goal|']);
});

test('al corregir un movimiento dice cuál y qué cambió', async ({ page }) => {
  const same = (value: unknown) => ({ before: value, after: value });
  const fixed = {
    ...{ amount: { before: 30, after: 35 }, note: same('Pan'), type: same('EXPENSE') },
    ...{ date: same('2026-12-20'), accountId: same('a-1') },
  };
  await signedIn(page, {
    ...DATA,
    'GET /audit-log': ok({
      items: [entry(9, '2026-12-24T15:05:00Z', 'transaction', 'UPDATE', fixed)],
    }),
  });
  await page.goto('/settings/history');
  await expect(items(page)).toContainText('Ana cambió un egreso: «Pan»');
  await expect(items(page)).toContainText('20 dic 2026 · Efectivo');
  await expect(page.getByRole('definition')).toHaveCount(1);
  await expect(page.getByRole('definition')).toContainText('S/ 30.00 → S/ 35.00');
  await expectSound(page);
});

test('si falla se puede reintentar', async ({ page }) => {
  let fails = true;
  await signedIn(page, {
    ...DATA,
    'GET /audit-log': (route) =>
      fails ? problem(500, 'INTERNAL_ERROR', 'x')(route) : audit(route),
  });
  await page.goto('/settings/history');
  await expect(page.getByText('Algo falló en el servidor')).toBeVisible();
  fails = false;
  await page.getByRole('button', { name: 'Reintentar' }).click();
  await expect(items(page)).toHaveCount(3);
});
