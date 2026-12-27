import { Page, expect, test } from '@playwright/test';
import { register } from './support';

/** Las tres vistas del proyecto. */
const see = (page: Page, view: 'Trabajos' | 'Por pagar' | 'Pagados') =>
  page.getByRole('radio', { name: view }).click();
/** Los pagos de una vista: van dentro de su mes. */
const payments = (page: Page, name: 'Pagos por pagar' | 'Pagos hechos') =>
  page.getByRole('list', { name }).getByRole('list').getByRole('listitem');
/** El saldo de una cuenta, en Cuentas. */
const balance = (page: Page, name: string) =>
  page
    .getByRole('region', { name: 'Efectivo, bancos y ahorro' })
    .getByRole('listitem')
    .filter({ hasText: name });
const row = (page: Page, name: string) => page.getByRole('listitem').filter({ hasText: name });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

test('un proyecto: áreas, trabajos, pagos programados, confirmarlos y eliminar', async ({
  page,
}) => {
  await register(page);
  await page.goto('/accounts');
  await button(page, '+ Nueva cuenta').click();
  await page.getByLabel('Nombre', { exact: true }).fill('Banco');
  await page.getByLabel('Saldo inicial').fill('5000');
  await button(page, 'Crear cuenta').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await page.goto('/projects');
  await button(page, '+ Nuevo proyecto').click();
  await expect(page.getByLabel('Nombre', { exact: true })).toBeFocused();
  await page.getByLabel('Nombre', { exact: true }).fill('Casa');
  await page.getByLabel(/^Presupuesto total/).fill('9000');
  await page.getByLabel('Estado').selectOption('IDEA');
  await button(page, 'Crear proyecto').click();
  await expect(page.getByRole('heading', { level: 2, name: 'Casa' })).toContainText('Idea');

  // El total es el que puso la persona: un trabajo no lo cambia. La respuesta se pierde y no se duplica
  await button(page, '+ Agregar trabajo').click();
  // El cuadro pone el cursor en su primer campo: antes de eso, lo escrito en otro acabaría en él
  await expect(page.getByLabel('Trabajo', { exact: true })).toBeFocused();
  await page.getByLabel('Trabajo', { exact: true }).fill('Enchape');
  await page.getByLabel(/^Presupuesto/).fill('1000');
  await page.getByLabel('Área (opcional)').selectOption('new');
  await page.getByLabel('Nombre de la nueva área').fill('Cocina');
  await page.route(
    '**/api/v1/projects/*/items',
    async (route) => {
      await route.fetch();
      await route.abort();
    },
    { times: 1 },
  );
  await button(page, 'Agregar').click();
  await expect(page.getByText('No se pudo conectar con el servidor')).toBeVisible();
  await button(page, 'Agregar').click();
  await expect(page.getByText('Trabajo agregado.')).toBeVisible();
  await expect(row(page, 'Enchape')).toHaveCount(1);
  // El estado avanza solo: con el trabajo, y después con los pagos programados
  const title = page.getByRole('heading', { level: 2, name: 'Casa' });
  await expect(title).toContainText('Planificado');
  await expect(page.getByText('Presupuesto', { exact: true }).locator('..')).toContainText(
    'S/ 9,000.00Quedan S/ 8,000.00 libres: sin pagar, programar ni poner en trabajos.',
  );

  await button(page, 'Programar pagos').click();
  await page.getByLabel('Trabajo', { exact: true }).selectOption({ label: 'Cocina · Enchape' });
  await page.getByLabel('N.º de pagos').fill('2');
  await button(page, 'Programar').click();
  await expect(page.getByText('Pagos programados.')).toBeVisible();
  const planned = payments(page, 'Pagos por pagar');
  await expect(planned).toHaveCount(2);
  await expect(title).toContainText('En curso');
  await expect(planned.first()).toContainText('Pago 1 de 2');

  // Confirmar el primero: sigue siendo de ese trabajo
  await planned.first().getByRole('button').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Marcar como pagado' }).click();
  await expect(page.getByText('Marcado como pagado.')).toBeVisible();
  await see(page, 'Trabajos');
  const work = page.getByRole('region', { name: 'Cocina' }).getByRole('listitem');
  await expect(work).toContainText('Adelanto');
  await expect(work).toContainText('S/ 500.00 de S/ 1,000.00');

  // Pagar de más, y verlo en Semana con su trabajo y su proyecto
  await button(page, 'Pagar Enchape').click();
  await page.getByLabel(/^Monto/).fill('600');
  await expect(page.getByRole('dialog')).toContainText('Pagado de más: S/ 1,100.00');
  await button(page, 'Guardar pago').click();
  await expect(page.getByText('Pago guardado.')).toBeVisible();
  await expect(work).toContainText('Pagado de más');
  await page.goto('/week');
  await expect(row(page, 'Enchape')).toContainText('Casa');
  await page.goto('/accounts');
  await expect(balance(page, 'Banco')).toContainText('3,900.00');

  // Con pagos no se elimina: ni el trabajo ni el proyecto
  await page.goto('/projects');
  await expect(page.getByRole('radio', { name: 'Pagados 2' })).toBeVisible();
  await expect(button(page, 'Eliminar')).toHaveCount(0);
  await button(page, 'Eliminar Enchape').click();
  const ask = page.getByRole('dialog', { name: '¿Eliminar este trabajo?' });
  await ask.getByRole('button', { name: 'Eliminar' }).click();
  await expect(ask.getByRole('alert')).toContainText('tiene pagos');
  await ask.getByRole('button', { name: 'Cancelar' }).click();

  // Al eliminar un pago hecho desde su fila, vuelve a faltar
  await see(page, 'Pagados');
  const done = payments(page, 'Pagos hechos');
  await done
    .filter({ hasText: '600.00' })
    .getByRole('button', { name: /^Eliminar/ })
    .click();
  await page.getByRole('dialog').getByRole('button', { name: 'Eliminar' }).click();
  await expect(done).toHaveCount(1);
  await expect(page.getByText('Falta pagar', { exact: true }).locator('..')).toContainText(
    '8,500.00',
  );
});

test('un proyecto sin pagos se edita y se elimina', async ({ page }) => {
  await register(page);
  await page.goto('/projects');
  await button(page, '+ Nuevo proyecto').click();
  await page.getByLabel('Nombre', { exact: true }).fill('Puerta');
  await page.getByLabel('Estado').selectOption('IDEA');
  await button(page, 'Crear proyecto').click();
  await expect(page.getByRole('heading', { level: 2, name: 'Puerta' })).toBeVisible();
  await button(page, 'Editar proyecto').click();
  // El cuadro pone el cursor en su primer campo al abrirse: escribir antes metería ahí el texto
  await expect(page.getByLabel('Nombre', { exact: true })).toBeFocused();
  await page.getByLabel('Responsable').fill('Rosa');
  await page.getByLabel('Empieza').fill('2027-01-04');
  await page.getByLabel('Termina').fill('2027-01-17');
  await page.getByLabel('Estado').selectOption('PLANNED');
  await button(page, 'Guardar cambios').click();
  await expect(page.getByText('Responsable: Rosa · 4 ene – 17 ene 2027')).toBeVisible();
  await expect(page.getByText('2 semanas')).toBeVisible();
  await button(page, 'Eliminar').click();
  await button(page, 'Eliminar proyecto').click();
  await expect(page.getByText('Aún no tienes proyectos')).toBeVisible();
});

test('se completa el pago y termina solo; el siguiente proyecto va arriba', async ({ page }) => {
  await register(page);
  await page.goto('/accounts');
  await button(page, '+ Nueva cuenta').click();
  await page.getByLabel('Nombre', { exact: true }).fill('Banco');
  await page.getByLabel('Saldo inicial').fill('500');
  await button(page, 'Crear cuenta').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.goto('/projects');
  const create = async (name: string) => {
    await button(page, '+ Nuevo proyecto').click();
    await expect(page.getByLabel('Nombre', { exact: true })).toBeFocused();
    await page.getByLabel('Nombre', { exact: true }).fill(name);
    await page.getByLabel(/^Presupuesto total/).fill('300');
    await page.getByLabel('Estado').selectOption('PLANNED');
    await button(page, 'Crear proyecto').click();
    await expect(page.getByRole('heading', { level: 2, name })).toContainText('Planificado');
  };
  await create('Viaje');
  await create('Fiesta');
  const cards = page.getByRole('list', { name: 'Tus proyectos' }).getByRole('listitem');
  await expect(cards.first()).toContainText('Fiesta');

  await button(page, '+ Registrar pago').click();
  await page.getByLabel(/^Monto/).fill('300');
  await button(page, 'Guardar pago').click();
  const fiesta = page.getByRole('heading', { level: 2, name: 'Fiesta' });
  await expect(fiesta).toContainText('Terminado');
  await expect(cards.first()).toContainText('Viaje');
  await expect(cards.last()).toContainText('Terminados');

  // Sin ese pago vuelve a faltar, y a mano también se puede terminar
  await payments(page, 'Pagos hechos')
    .getByRole('button', { name: /^Eliminar/ })
    .click();
  await page.getByRole('dialog').getByRole('button', { name: 'Eliminar' }).click();
  await expect(fiesta).toContainText('Planificado');
  await button(page, 'Editar proyecto').click();
  await page.getByLabel('Estado').selectOption('DONE');
  await button(page, 'Guardar cambios').click();
  await expect(fiesta).toContainText('Terminado');
  await button(page, 'Reabrir').click();
  await expect(fiesta).toContainText('En curso');
});
