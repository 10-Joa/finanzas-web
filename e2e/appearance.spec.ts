import { Page, expect, test } from '@playwright/test';
import { PERSON, TOKENS, expectSound, ok, problem, signedIn } from './support';

const COLORS = [...['GREEN', 'TEAL', 'BLUE', 'INDIGO', 'PURPLE', 'PINK', 'TERRACOTTA', 'GRAPHITE']];
const html = (page: Page) => page.locator('html');
const card = (page: Page) => page.getByRole('region', { name: 'Apariencia' });
const pageColor = (page: Page) =>
  page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const DARK = 'rgb(16, 21, 19)';
const LIGHT = 'rgb(246, 247, 245)';

/** Texto y fondo que se usan juntos, y el contraste mínimo de WCAG AA: 4.5 en textos, 3 en dibujos y bordes de foco. */
const PAIRS: [string, string, number][] = [
  ...['page', 'surface'].flatMap((under): [string, string, number][] => [
    ['text', under, 4.5],
    ['text-muted', under, 4.5],
    ['primary-strong', under, 4.5],
    ['income', under, 4.5],
    ['expense', under, 4.5],
    ['danger', under, 4.5],
    ['ongoing', under, 4.5],
    ['planned', under, 4.5],
    ['primary', under, 3],
    ['field-border', under, 3],
  ]),
  ['on-primary', 'primary', 4.5],
  ['on-primary', 'primary-strong', 4.5],
  ['on-primary', 'expense', 4.5],
  ['primary-strong', 'primary-soft', 4.5],
  ['text', 'primary-soft', 4.5],
  ['text-muted', 'primary-soft', 4.5],
  ['danger', 'danger-soft', 4.5],
  ['planned', 'planned-soft', 4.5],
  ['ongoing', 'ongoing-soft', 4.5],
];

test('los ocho colores se leen bien, en claro y en oscuro', async ({ page }, { project }) => {
  test.skip(project.name !== 'escritorio', 'No depende del tamaño');
  await signedIn(page);
  await page.goto('/settings');
  await expect(card(page)).toBeVisible();
  const result = await page.evaluate(
    ({ colors, pairs }) => {
      const root = document.documentElement;
      const light = (hex: string) => {
        const [r, g, b] = [1, 3, 5].map((at) => {
          const c = parseInt(hex.slice(at, at + 2), 16) / 255;
          return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const seen = new Set<string>();
      const poor: string[] = [];
      for (const theme of ['light', 'dark']) {
        for (const color of colors) {
          root.dataset['theme'] = theme;
          root.dataset['color'] = color;
          const style = getComputedStyle(root);
          const value = (name: string) => style.getPropertyValue(`--color-${name}`).trim();
          seen.add(value('primary'));
          for (const [over, under, least] of pairs) {
            const [a, b] = [light(value(over)), light(value(under))].sort((x, y) => y - x);
            const ratio = (a + 0.05) / (b + 0.05);
            // Al revés y no `ratio < least`: si un color no se pudo leer, también es un fallo
            if (!(ratio >= least))
              poor.push(`${theme} ${color}: ${over} sobre ${under} = ${ratio.toFixed(2)}`);
          }
        }
      }
      return { poor, different: seen.size };
    },
    { colors: COLORS, pairs: PAIRS },
  );
  expect(result.poor).toEqual([]);
  expect(result.different).toBe(16);
});

test('el tema se elige en Ajustes, se recuerda y no parpadea al abrir', async ({ page }) => {
  await signedIn(page);
  await page.goto('/settings');
  await expect.poll(() => pageColor(page)).toBe(LIGHT);
  await card(page).getByRole('radio', { name: 'Oscuro' }).check();
  await expect.poll(() => pageColor(page)).toBe(DARK);
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#101513');
  await expectSound(page);

  // Aunque la app tarde en arrancar, la página ya sale oscura
  await page.route('**/main*.js', () => undefined);
  await page.goto('/summary', { waitUntil: 'commit' });
  await expect(html(page)).toHaveAttribute('data-theme', 'dark');
  await expect.poll(() => pageColor(page)).toBe(DARK);
  await page.unroute('**/main*.js');

  await page.goto('/settings');
  await expect(card(page).getByRole('radio', { name: 'Oscuro' })).toBeChecked();
  await card(page).getByRole('radio', { name: 'Claro' }).check();
  await expect.poll(() => pageColor(page)).toBe(LIGHT);
});

test('«Como el equipo» sigue al equipo; lo elegido a mano, no', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await signedIn(page);
  await page.goto('/settings');
  await expect(card(page).getByRole('radio', { name: 'Como el equipo' })).toBeChecked();
  await expect(html(page)).toHaveAttribute('data-theme', 'dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(html(page)).toHaveAttribute('data-theme', 'light');
  await card(page).getByRole('radio', { name: 'Claro' }).check();
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.reload();
  await expect(card(page).getByRole('radio', { name: 'Claro' })).toBeChecked();
  await expect(html(page)).toHaveAttribute('data-theme', 'light');
});

test('el tema cambia también en las otras pestañas', async ({ page, context }) => {
  await signedIn(page);
  await page.goto('/settings');
  const other = await context.newPage();
  await signedIn(other);
  await other.goto('/settings');
  await card(other).getByRole('radio', { name: 'Oscuro' }).check();
  await expect(html(page)).toHaveAttribute('data-theme', 'dark');
  await expect(card(page).getByRole('radio', { name: 'Oscuro' })).toBeChecked();
});

test('el color se guarda en la cuenta y al salir no queda para otra persona', async ({ page }) => {
  let color = 'GREEN';
  await signedIn(page, {
    'POST /auth/refresh': (route) =>
      ok({ ...TOKENS, user: { ...PERSON, accentColor: color } })(route),
    'PUT /me/appearance': (route) => {
      color = (route.request().postDataJSON() as { accentColor: string }).accentColor;
      return ok({ ...PERSON, accentColor: color })(route);
    },
    'POST /auth/logout': ok(),
  });
  await page.goto('/settings');
  await expect(card(page).getByRole('radio', { name: 'Verde' })).toBeChecked();
  await card(page).getByRole('radio', { name: 'Azul' }).check();
  await expect(html(page)).toHaveAttribute('data-color', 'BLUE');
  await expect.poll(() => color).toBe('BLUE');
  await expectSound(page);

  await page.reload();
  await expect(card(page).getByRole('radio', { name: 'Azul' })).toBeChecked();
  await page.goto('/more');
  await page.getByRole('main').getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(page).toHaveURL(/login/);
  await expect(html(page)).toHaveAttribute('data-color', 'GREEN');
  expect(await page.evaluate(() => localStorage.getItem('finanzas.color'))).toBeNull();
});

test('si no se puede guardar el color, vuelve el que había y lo dice', async ({ page }) => {
  await signedIn(page, { 'PUT /me/appearance': problem(500, 'INTERNAL_ERROR', 'Algo falló') });
  await page.goto('/settings');
  // Sin `check()`: comprueba que queda marcada, y aquí se desmarca
  await card(page).getByText('Rosa').click();
  await expect(card(page).getByRole('alert')).not.toBeEmpty();
  await expect(card(page).getByRole('radio', { name: 'Verde' })).toBeChecked();
  await expect(html(page)).toHaveAttribute('data-color', 'GREEN');
});
