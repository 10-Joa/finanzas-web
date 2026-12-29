import { Page, expect, test } from '@playwright/test';
import { registerVerified } from './support';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const figure = (page: Page, label: string) =>
  page
    .getByRole('term')
    .filter({ hasText: new RegExp(`^${label}$`) })
    .locator('..');
const closed = (page: Page) => expect(page.getByRole('dialog')).toHaveCount(0);

test('una meta: gastos que no cambian su monto, aportes, retiro, simulador, foto y eliminar', async ({
  page,
}) => {
  await registerVerified(page);
  await page.goto('/accounts');
  for (const [name, opening] of [
    ['Banco', '5000'],
    ['Ahorros', '0'],
  ]) {
    await button(page, '+ Nueva cuenta').click();
    await page.getByLabel('Nombre', { exact: true }).fill(name);
    await page.getByLabel('Tipo', { exact: true }).selectOption('SAVINGS');
    await page.getByLabel('Saldo inicial').fill(opening);
    await button(page, 'Crear cuenta').click();
    await closed(page);
  }

  await page.goto('/goals');
  await button(page, '+ Nueva meta').click();
  await expect(page.getByLabel('Nombre', { exact: true })).toBeFocused();
  await page.getByLabel('Nombre', { exact: true }).fill('Viaje');
  await page.getByLabel('Estado').selectOption('Idea');
  await page.getByText('Aporte al mes, cuenta y moneda').click();
  await page.getByLabel('Cuenta donde la guardas').selectOption('Ahorros');
  await button(page, 'Crear meta').click();
  await closed(page);
  const title = page.getByRole('heading', { level: 2, name: 'Viaje' });
  await expect(title).toContainText('Idea');

  // Sin monto vale la suma de los gastos; al poner uno, los gastos son partes de él
  await page.getByRole('radio', { name: 'Ficha y gastos' }).click();
  await button(page, '+ Agregar gasto').click();
  await expect(page.getByLabel('¿En qué?')).toBeFocused();
  await page.getByLabel('¿En qué?').fill('Pasajes');
  await page.getByLabel('Monto (PEN)').fill('800');
  await button(page, 'Agregar').click();
  await closed(page);
  await expect(figure(page, 'Meta')).toContainText('S/ 800.00La suma de sus gastos.');
  await expect(title).toContainText('En marcha');
  await button(page, 'Editar meta').click();
  await page.getByLabel(/^¿Cuánto quieres juntar/).fill('3000');
  await button(page, 'Guardar cambios').click();
  await closed(page);
  await expect(figure(page, 'Meta')).toContainText(
    'S/ 3,000.00S/ 800.00 en gastos y S/ 2,200.00 sin repartir.',
  );

  // Un aporte es una transferencia; al editarla, la meta la sigue, también su nota
  await button(page, '+ Agregar aporte').click();
  await page.getByLabel('Monto (PEN)').fill('600');
  await button(page, 'Guardar aporte').click();
  await closed(page);
  await expect(figure(page, 'Ahorrado')).toContainText('S/ 600.00');
  await page.getByRole('button', { name: /^Editar aporte, / }).click();
  await page
    .getByLabel(/^Monto/)
    .first()
    .fill('900');
  await page.getByLabel(/^Nota/).fill('Gratificación');
  await button(page, 'Guardar cambios').click();
  await closed(page);
  await expect(figure(page, 'Ahorrado')).toContainText('S/ 900.00');
  await expect(page.getByRole('button', { name: /^Editar gratificación, / })).toBeVisible();

  await page.getByRole('radio', { name: 'Simulador' }).click();
  await expect(page.getByText(/^Con S.* al mes llegarías en$/)).toBeVisible();
  await page.getByLabel('Otro plazo (años)').fill('0.5');
  await expect(page.getByRole('listitem').filter({ hasText: '0.5 años' })).toContainText(
    'S/ 350.00',
  );

  // Se retira al lograrla: sigue lograda
  await button(page, '+ Agregar aporte').click();
  await page.getByLabel('Monto (PEN)').fill('2100');
  await button(page, 'Guardar aporte').click();
  await closed(page);
  await expect(title).toContainText('Lograda');
  await button(page, 'Retirar').click();
  await page.getByLabel('Monto (PEN)').fill('800');
  await page.getByRole('dialog').getByRole('button', { name: 'Retirar' }).click();
  await closed(page);
  await expect(figure(page, 'Ahorrado')).toContainText('S/ 2,200.00');
  await expect(title).toContainText('Lograda');

  // La foto llega reducida, se ve y se quita
  await page.getByRole('radio', { name: 'Ficha y gastos' }).click();
  const photo = await page.screenshot();
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'foto.png', mimeType: 'image/png', buffer: photo });
  await expect(page.getByRole('img', { name: 'Foto de Viaje' })).toBeVisible();
  await button(page, 'Quitar foto').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Quitar foto' }).click();
  await closed(page);
  await expect(page.getByRole('img', { name: 'Foto de Viaje' })).toHaveCount(0);

  // Los aportes y el retiro se ven en la cuenta donde se guarda
  await page.getByRole('link', { name: 'Se guarda en Ahorros' }).click();
  const moves = page.getByRole('region', { name: 'Movimientos' }).getByRole('listitem');
  await expect(moves).toHaveCount(3);
  await expect(page.getByText('Saldo de hoy')).toContainText('S/ 2,200.00');
  await expect(moves.filter({ hasText: 'Gratificación' })).toContainText('+900.00');
  await expect(moves.filter({ hasText: '−800.00' })).toHaveCount(1);

  await page.goto('/summary');
  await expect(figure(page, 'Ahorrado este mes')).toContainText('S/ 2,200.00');
  await expect(figure(page, 'Egresos')).toContainText('S/ 0.00');
  await page.goto('/goals');
  await page.getByRole('link', { name: /Viaje/ }).click();
  await button(page, 'Eliminar').click();
  await button(page, 'Eliminar meta').click();
  await expect(page.getByText('Aún no tienes metas')).toBeVisible();
});
