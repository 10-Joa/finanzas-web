import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const PAGES = [
  '/summary',
  '/week',
  '/accounts',
  '/installments',
  '/goals',
  '/projects',
  '/reports',
  '/settings',
  '/more',
  '/transactions/new',
  '/no-existe',
];

test('la navegación corresponde al tamaño de la pantalla', async ({ page }, { project }) => {
  await page.goto('/');
  await expect(page).toHaveURL('/summary');
  const side = page.getByRole('navigation', { name: 'Secciones', exact: true });
  const bottom = page.getByRole('navigation', { name: 'Secciones principales' });
  const mobile = project.name === 'movil';
  await expect(bottom).toBeVisible({ visible: mobile });
  await expect(side).toBeVisible({ visible: !mobile });
  // Una sola forma visible de anotar: el «+» en el celular, el botón en los demás
  await expect(page.getByRole('link', { name: /Nuevo movimiento/ })).toHaveCount(1);
  if (!mobile) {
    const width = (await side.boundingBox())?.width;
    expect(width).toBe(project.name === 'tablet' ? 88 : 200);
  }
});

test('se llega a Proyectos desde el menú', async ({ page }, { project }) => {
  await page.goto('/');
  if (project.name === 'movil') {
    await page.getByRole('link', { name: 'Más' }).click();
  }
  await page.getByRole('link', { name: 'Proyectos' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Proyectos' })).toBeVisible();
  await expect(page).toHaveTitle('Proyectos · Finanzas');
  await expect(page.getByRole('main')).toBeFocused();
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
  test(`${path}: accesible, sin desplazarse de lado y con controles de 44 px`, async ({ page }) => {
    const problems: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') problems.push(message.text());
    });
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' ')}`)).toEqual([]);

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBe(0);

    for (const control of await page.locator('a:visible, button:visible').all()) {
      const box = await control.boundingBox();
      expect(box?.height, await control.innerText()).toBeGreaterThanOrEqual(44);
    }
    expect(problems).toEqual([]);
  });
}
