import { Page, expect, test } from '@playwright/test';
import { Answer, WORKSPACE, expectSound, ok, problem, signedIn } from './support';

const HOME = { ...WORKSPACE, id: 'w-2', name: 'Hogar' };
const SHARED = { ...WORKSPACE, id: 'w-3', name: 'Oficina', role: 'EDITOR' };
const LOADED = { ...WORKSPACE, id: 'w-9', name: 'Hogar' };
const backup = (name = 'Hogar') => ({
  name: 'copia.finanzas',
  mimeType: 'application/octet-stream',
  buffer: Buffer.from(
    `${JSON.stringify({
      format: 'finanzas-backup',
      version: 1,
      createdAt: '2026-12-20T15:05:00Z',
      workspace: { name },
      counts: { accounts: 5, transactions: 320, goals: 1 },
    })}\n{"end":0}\n`,
  ),
});
const pick = (page: Page, name?: string) =>
  page.getByLabel('Archivo de la copia').setInputFiles(backup(name));
const submit = (page: Page, name: string | RegExp) => page.getByRole('button', { name });

/** Lo que llega en el formulario, sin el archivo. */
function sentFields(body: string | null): Record<string, string> {
  const fields = [...(body ?? '').matchAll(/name="(\w+)"\r\n\r\n([^\r]*)\r\n/g)];
  return Object.fromEntries(fields.map(([, name, value]) => [name, value]));
}

function server(before: unknown[], loaded: unknown = LOADED) {
  const sent: Record<string, string>[] = [];
  const spaces = [...before];
  const answers: Record<string, Answer> = {
    'GET /workspaces': (route) => ok(spaces)(route),
    'POST /backups/restore': (route) => {
      expect(route.request().headers()['x-workspace-id']).toBeUndefined();
      sent.push(sentFields(route.request().postDataBuffer()?.toString('utf8') ?? null));
      spaces.push(loaded);
      return ok({ id: 'w-9', name: (loaded as { name: string }).name }, 201)(route);
    },
  };
  return { answers, sent };
}

test('descargar cada espacio propio desde Ajustes', async ({ page }) => {
  await signedIn(page, {
    'GET /workspaces': ok([WORKSPACE, HOME, SHARED]),
    'GET /backups': (route) =>
      route.fulfill({ contentType: 'application/octet-stream', body: 'copia' }),
  });
  await page.goto('/settings');
  await page.getByRole('link', { name: 'Descargar o cargar una copia' }).click();
  await expect(page.getByRole('button', { name: /^Descargar «/ })).toHaveCount(2);
  await expect(page.getByText('quien tenga el archivo puede ver tus datos')).toBeVisible();
  await expectSound(page);
  const file = page.waitForEvent('download');
  await submit(page, 'Descargar «Hogar»').click();
  // El Safari de las pruebas en Linux (la CI) cambia los espacios por guiones bajos
  expect((await file).suggestedFilename()).toMatch(/^Copia[ _]de[ _]Hogar/);
});

test('si no hay otro con ese nombre, se carga y se abre', async ({ page }) => {
  const { answers, sent } = server([WORKSPACE]);
  await signedIn(page, answers);
  await page.goto('/settings/backup');
  await pick(page);
  await expect(page.getByText('Copia de «Hogar»')).toBeVisible();
  await expect(
    page.getByText('del 20 dic, 10:05. Trae 5 cuentas, 320 movimientos y 1 meta.'),
  ).toBeVisible();
  await expect(page.getByRole('radio')).toHaveCount(0);
  await expect(page.getByLabel('Nombre del espacio')).toHaveValue('Hogar');
  await expectSound(page);
  await submit(page, 'Cargar la copia').click();
  await expect(page).toHaveURL('/summary');
  await expect(page.getByText('«Hogar» está cargado. Ya estás en él.')).toBeVisible();
  expect(sent).toEqual([{ name: 'Hogar' }]);
  expect(await page.evaluate(() => localStorage.getItem('finanzas.workspace'))).toBe('w-9');
});

test('si ya hay uno con ese nombre pregunta, y reemplazarlo pide la contraseña', async ({
  page,
}) => {
  const { answers, sent } = server([HOME, WORKSPACE]);
  await signedIn(page, answers);
  await page.goto('/settings/backup');
  await pick(page);
  await expect(
    page.getByText('Ya tienes un espacio que se llama «Hogar». ¿Qué hacemos?'),
  ).toBeVisible();
  await expect(page.getByRole('radio', { checked: true })).toHaveCount(0);
  await submit(page, 'Cargar la copia').click();
  await expect(page.getByText('Falta elegir si lo reemplazas o creas uno nuevo.')).toBeVisible();
  await page.getByRole('radio', { name: /Reemplazar el que tengo/ }).check();
  await expect(page.getByText('Hasta entonces puedes recuperarlo.')).toBeVisible();
  await expect(submit(page, 'Reemplazar «Hogar»')).toHaveClass(/danger/);
  await expectSound(page);
  await submit(page, 'Reemplazar «Hogar»').click();
  await expect(page.getByText('Escribe tu contraseña.')).toBeVisible();
  expect(sent).toEqual([]);
  await page.getByLabel('Tu contraseña').fill('MiClave2026');
  await submit(page, 'Reemplazar «Hogar»').click();
  await expect(page).toHaveURL('/summary');
  expect(sent).toEqual([{ replaceWorkspaceId: 'w-2', password: 'MiClave2026' }]);
});

test('o crea uno nuevo, con otro nombre para distinguirlos', async ({ page }) => {
  const { answers, sent } = server([HOME, WORKSPACE], { ...LOADED, name: 'Hogar (copia)' });
  await signedIn(page, answers);
  await page.goto('/settings/backup');
  await pick(page);
  await page.getByRole('radio', { name: /Crear uno nuevo/ }).check();
  await expect(page.getByLabel('Nombre del espacio')).toHaveValue('Hogar (copia)');
  await expect(page.getByLabel('Tu contraseña')).toHaveCount(0);
  await submit(page, 'Cargar la copia').click();
  await expect(page).toHaveURL('/summary');
  expect(sent).toEqual([{ name: 'Hogar (copia)' }]);
});

test('un espacio ajeno, o que ya se va a borrar, no se reemplaza', async ({ page }) => {
  const going = { ...HOME, deletionAt: '2027-01-09T17:00:00Z', deletionReason: 'SPACE' };
  await signedIn(page, { 'GET /workspaces': ok([WORKSPACE, SHARED, going]) });
  await page.goto('/settings/backup');
  for (const name of ['Oficina', 'Hogar']) {
    await pick(page, name);
    await expect(page.getByLabel('Nombre del espacio')).toHaveValue(`${name} (copia)`);
    await expect(page.getByRole('radio')).toHaveCount(0);
  }
});

test('lo que no es una copia se dice, y un rechazo del servidor deja corregir', async ({
  page,
}) => {
  await signedIn(page, {
    'GET /workspaces': ok([HOME, WORKSPACE]),
    'POST /backups/restore': (route) =>
      sentFields(route.request().postDataBuffer()?.toString('utf8') ?? null)['password']
        ? problem(422, 'CURRENT_PASSWORD_INCORRECT', 'La contraseña no coincide')(route)
        : problem(
            422,
            'BACKUP_INVALID',
            'Esta copia no se puede cargar: está incompleta. Descárgala otra vez',
          )(route),
  });
  await page.goto('/settings/backup');
  await page
    .getByLabel('Archivo de la copia')
    .setInputFiles({ name: 'banco.csv', mimeType: 'text/csv', buffer: Buffer.from('fecha,monto') });
  await expect(page.getByText('Este archivo no es una copia de Finanzas.')).toBeVisible();
  await expect(submit(page, 'Cargar la copia')).toHaveCount(0);
  await expectSound(page);
  await pick(page);
  await expect(page.getByText('Este archivo no es una copia')).toHaveCount(0);
  await page.getByRole('radio', { name: /Reemplazar/ }).check();
  await page.getByLabel('Tu contraseña').fill('otra');
  await submit(page, 'Reemplazar «Hogar»').click();
  await expect(page.getByText('La contraseña no coincide')).toBeVisible();
  await page.getByRole('radio', { name: /Crear uno nuevo/ }).check();
  await submit(page, 'Cargar la copia').click();
  await expect(page.getByText('está incompleta. Descárgala otra vez')).toBeVisible();
  await expect(page).toHaveURL('/settings/backup');
});

test('quien no tiene ningún espacio puede empezar con su copia', async ({ page }) => {
  const { answers } = server([]);
  await signedIn(page, answers);
  await page.goto('/');
  await page.getByRole('link', { name: 'Tengo una copia de seguridad' }).click();
  await expect(page.getByRole('heading', { name: 'Vuelve a tu espacio' })).toBeVisible();
  await pick(page);
  await expectSound(page);
  await submit(page, 'Cargar la copia').click();
  await expect(page).toHaveURL('/summary');
});
