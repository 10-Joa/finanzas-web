import { expect, test } from '@playwright/test';
import { expectSound, signedIn } from './support';

const PAGES = [
  '/summary',
  '/week',
  '/week?view=month',
  '/accounts',
  '/accounts/no-existe',
  '/installments',
  '/recurring',
  '/goals',
  '/projects',
  '/reports',
  '/reports?period=year',
  '/reports?period=month',
  '/settings',
  '/budgets',
  '/settings/categories',
  '/settings/import',
  '/settings/history',
  '/settings/delete-account',
  '/more',
  '/transactions/new',
  '/no-existe',
];

test.beforeEach(({ page }) => signedIn(page));

test('la navegación corresponde al tamaño de la pantalla', async ({ page }, { project }) => {
  await page.goto('/');
  await expect(page).toHaveURL('/summary');
  const side = page.getByRole('navigation', { name: 'Secciones', exact: true });
  const bottom = page.getByRole('navigation', { name: 'Secciones principales' });
  const mobile = project.name.startsWith('movil');
  await expect(bottom).toBeVisible({ visible: mobile });
  await expect(side).toBeVisible({ visible: !mobile });
  // Una sola forma visible de anotar: el «+» en el celular, el botón en los demás
  const add = page.getByRole('link', { name: 'Nuevo movimiento' });
  await expect(add).toHaveCount(mobile ? 1 : 0);
  await expect(page.getByRole('button', { name: '+ Nuevo movimiento' })).toHaveCount(
    mobile ? 0 : 1,
  );
  if (!mobile) {
    const width = (await side.boundingBox())?.width;
    expect(width).toBe(project.name === 'tablet' ? 88 : 200);
  }
});

test('en el menú cada sección lleva su icono', async ({ page }, { project }) => {
  test.skip(project.name.startsWith('movil'), 'No tiene menú lateral');
  await page.goto('/');
  const side = page.getByRole('navigation', { name: 'Secciones', exact: true });
  const links = side.getByRole('link');
  await expect(links).not.toHaveCount(0);
  for (const link of await links.all()) {
    await expect(link.locator('svg')).toBeVisible();
    // Texto en una línea: el icono no lo parte
    if (project.name === 'escritorio') expect((await link.boundingBox())?.height).toBe(44);
  }
  await expect(side.getByRole('button', { name: 'Cerrar sesión' }).locator('svg')).toBeVisible();
});

test('el menú se oculta y se vuelve a mostrar, y se recuerda', async ({ page }, { project }) => {
  test.skip(project.name.startsWith('movil'), 'No tiene menú lateral');
  await page.goto('/settings');
  const side = page.getByRole('navigation', { name: 'Secciones', exact: true });
  const main = page.getByRole('main');
  const hide = page.getByRole('button', { name: 'Ocultar menú' });
  const show = page.getByRole('button', { name: 'Mostrar menú' });
  await expect(show).toHaveCount(0);
  await hide.focus();
  await page.keyboard.press('Enter');
  await expect(side).toBeHidden();
  await expect(show).toBeFocused();
  expect((await main.boundingBox())?.width).toBe(page.viewportSize()?.width);
  await expectSound(page);

  // Sigue oculto al recargar y al cambiar de página
  await page.reload();
  await expect(show).toBeVisible();
  await page.goto('/accounts');
  await expect(page.getByRole('heading', { level: 1, name: 'Cuentas' })).toBeVisible();
  await expect(side).toBeHidden();

  await show.focus();
  await page.keyboard.press('Enter');
  await expect(side).toBeVisible();
  await expect(hide).toBeFocused();
  await expect(show).toHaveCount(0);
  await page.reload();
  await expect(side).toBeVisible();
  await expect(show).toHaveCount(0);
});

test('con el menú oculto en el equipo, el celular sigue igual', async ({ page }, { project }) => {
  test.skip(!project.name.startsWith('movil'), 'Solo el celular');
  await page.addInitScript(() => localStorage.setItem('finanzas.menu', 'hidden'));
  await page.goto('/');
  await expect(page.getByRole('navigation', { name: 'Secciones principales' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Mostrar menú' })).toHaveCount(0);
});

test('se llega a Proyectos desde el menú', async ({ page }, { project }) => {
  await page.goto('/');
  if (project.name.startsWith('movil')) {
    await page.getByRole('link', { name: 'Más' }).click();
  }
  await page.getByRole('link', { name: 'Proyectos' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Proyectos' })).toBeVisible();
  await expect(page).toHaveTitle('Proyectos · Finanzas');
  await expect(page.getByRole('main')).toBeFocused();
});

test('al avanzar con el teclado, la barra de abajo no tapa lo que tiene el foco', async ({ page }, {
  project,
}) => {
  test.skip(!project.name.startsWith('movil'), 'Solo el celular tiene barra abajo');
  await page.goto('/settings');
  await expect(page.getByRole('heading', { name: 'Tu cuenta' })).toBeVisible();
  const covered: string[] = [];
  for (let i = 0; i < 45; i++) {
    await page.keyboard.press('Tab');
    const hidden = await page.evaluate(() => {
      const [focused, bar] = [document.activeElement, document.querySelector('.bottom')];
      if (!focused || !bar || bar.contains(focused) || !focused.closest('main')) return null;
      const { top, bottom } = focused.getBoundingClientRect();
      const limit = bar.getBoundingClientRect().top;
      return top < limit && bottom <= limit + 1 ? null : focused.outerHTML.slice(0, 120);
    });
    if (hidden) covered.push(hidden);
  }
  expect(covered).toEqual([]);
});

test('con el teclado se puede saltar el menú', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.keyboard.press('Tab');
  const skip = page.getByRole('button', { name: 'Saltar al contenido' });
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
});

for (const path of PAGES) {
  test(`${path}: se lee bien en oscuro`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expectSound(page);
  });

  test(`${path}: accesible, sin desplazarse de lado y con controles de 44 px`, async ({ page }) => {
    const problems: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') problems.push(message.text());
    });
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    await expectSound(page);
    expect(problems).toEqual([]);
  });
}
