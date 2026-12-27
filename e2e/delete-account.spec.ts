import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { PERSON, TOKENS, WORKSPACE, api, expectSound, ok, problem, signedIn } from './support';

const HOME = { ...WORKSPACE, id: 'w-2', name: 'Hogar' };
const WORK = { ...WORKSPACE, id: 'w-3', name: 'Oficina', role: 'EDITOR' };
const ME = { userId: PERSON.id, name: 'Ana', email: PERSON.email, role: 'OWNER' };
const BETO = { userId: 'p-2', name: 'Beto', email: 'beto@correo.com', role: 'VIEWER' };
const CARLA = { userId: 'p-3', name: 'Carla', email: 'carla@correo.com', role: 'EDITOR' };
// A mediodía: el día es el mismo en cualquier zona horaria de América
const AT = '2027-01-09T17:00:00Z';
const LEAVING = { ...PERSON, deletionAt: AT };
const SPACES = {
  'GET /workspaces': ok([WORKSPACE, HOME, WORK]),
  'GET /workspaces/w-2/members': ok([ME, BETO, CARLA]),
};

test('eliminar la cuenta: dice qué pasa, exige decidir y pide la contraseña', async ({ page }) => {
  const sent: unknown[] = [];
  await signedIn(page, {
    ...SPACES,
    'POST /me/deletion': (route) => {
      sent.push(route.request().postDataJSON());
      return ok(LEAVING)(route);
    },
  });
  await page.goto('/settings');
  const leave = page.getByRole('link', { name: 'Eliminar mi cuenta' });
  await expect(leave).toHaveCSS('border-top-width', '1px');
  await leave.click();
  await expect(page).toHaveURL('/settings/delete-account');
  const what = page.getByRole('region', { name: 'Qué pasará' });
  await expect(what).toContainText('14 días para arrepentirte');
  await expect(what).toContainText('Se cerrará tu sesión en todos tus dispositivos.');
  await expect(what).toContainText('Se borrará con todo lo que contiene: «Mis finanzas».');
  await expect(what).toContainText('Saldrás de «Oficina».');

  // Lo que solo usa ella ya viene como «Borrarlo»; lo que comparten otros, sin marcar
  await expect(
    page.getByRole('group', { name: '«Mis finanzas»' }).getByRole('radio', { checked: true }),
  ).toHaveAccessibleName(/^Borrarlo/);
  const home = page.getByRole('group', { name: '¿Qué hacemos con «Hogar»?' });
  await expect(page.getByRole('group')).toHaveCount(2);
  await expect(home.getByRole('radio')).toHaveCount(4);
  await expect(home.getByRole('radio', { checked: true })).toHaveCount(0);
  await expect(
    home.getByText(
      'Si sale antes o también elimina su cuenta, te avisaremos y tendrás al menos 3 días para elegir a otra persona.',
    ),
  ).toHaveCount(2);
  await expectSound(page);

  const submit = page.getByRole('button', { name: 'Eliminar mi cuenta' });
  await page.getByLabel('Tu contraseña').fill('MiClave2026');
  await submit.click();
  await expect(page.getByText('Falta elegir qué hacer con «Hogar».')).toBeVisible();
  expect(sent).toEqual([]);

  await home.getByRole('radio', { name: 'Pasarlo a Beto' }).check();
  await expect(page.getByText('Falta elegir qué hacer con «Hogar».')).toHaveCount(0);
  await submit.click();
  // El servidor cerró todas las sesiones: aquí también
  await expect(page).toHaveURL('/login');
  await expect(page.getByText('Tienes 14 días para recuperar tu cuenta')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('finanzas.refresh-token'))).toBeNull();
  expect(sent).toEqual([
    {
      password: 'MiClave2026',
      spaces: [{ workspaceId: 'w-2', action: 'TRANSFER', newOwnerId: 'p-2' }],
    },
  ]);

  // Al volver a entrar, solo puede recuperarla
  await page.unrouteAll();
  await api(page, { 'POST /auth/login': ok({ ...TOKENS, user: LEAVING }) });
  await page.getByLabel('Correo').fill(PERSON.email);
  await page.getByLabel('Contraseña', { exact: true }).fill('MiClave2026');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL('/recover-account');
});

test('borrar el espacio para todos se elige a propósito', async ({ page }) => {
  let sent: unknown;
  await signedIn(page, {
    ...SPACES,
    'POST /me/deletion': (route) => {
      sent = route.request().postDataJSON();
      return ok(LEAVING)(route);
    },
  });
  await page.goto('/settings/delete-account');
  await page.getByRole('radio', { name: 'Borrarlo para todos' }).check();
  await page.getByLabel('Tu contraseña').fill('MiClave2026');
  await page.getByRole('button', { name: 'Eliminar mi cuenta' }).click();
  await expect(page).toHaveURL('/login');
  expect(sent).toEqual({
    password: 'MiClave2026',
    spaces: [{ workspaceId: 'w-2', action: 'DELETE' }],
  });
});

test('una contraseña equivocada se dice en su campo y no pierde lo elegido', async ({ page }) => {
  await signedIn(page, {
    ...SPACES,
    'POST /me/deletion': problem(422, 'CURRENT_PASSWORD_INCORRECT', 'La contraseña no coincide'),
  });
  await page.goto('/settings/delete-account');
  await page.getByRole('radio', { name: 'Pasarlo a Carla' }).check();
  await page.getByLabel('Tu contraseña').fill('otra');
  await page.getByRole('button', { name: 'Eliminar mi cuenta' }).click();
  await expect(page.getByText('La contraseña no coincide')).toBeVisible();
  await expect(page.getByLabel('Tu contraseña')).toBeFocused();
  await expect(page.getByRole('radio', { name: 'Pasarlo a Carla' })).toBeChecked();
  await expect(page).toHaveURL('/settings/delete-account');
});

test('si la persona elegida ya salió, se vuelve a preguntar', async ({ page }) => {
  let members = [ME, BETO, CARLA];
  let sent = 0;
  await signedIn(page, {
    ...SPACES,
    'GET /workspaces/w-2/members': (route) => ok(members)(route),
    'POST /me/deletion': (route) => {
      members = [ME, CARLA];
      sent++;
      return problem(404, 'MEMBER_NOT_FOUND', 'Esa persona no es miembro del espacio')(route);
    },
  });
  await page.goto('/settings/delete-account');
  await page.getByRole('radio', { name: 'Pasarlo a Beto' }).check();
  await page.getByLabel('Tu contraseña').fill('MiClave2026');
  await page.getByRole('button', { name: 'Eliminar mi cuenta' }).click();
  await expect(page.getByText('Esa persona no es miembro del espacio')).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Pasarlo a Beto' })).toHaveCount(0);
  await expect(
    page.getByRole('group', { name: '«Hogar»' }).getByRole('radio', { checked: true }),
  ).toHaveCount(0);
  await expect(page.getByRole('radio', { name: 'Pasarlo a Carla' })).toBeVisible();

  // Lo elegido antes ya no vale: no se envía otra vez
  await page.getByRole('button', { name: 'Eliminar mi cuenta' }).click();
  await expect(page.getByText('Falta elegir qué hacer con «Hogar».')).toBeVisible();
  expect(sent).toBe(1);
});

test('a quien también va a eliminar su cuenta no se le puede pasar', async ({ page }) => {
  let members: object[] = [ME, BETO, CARLA];
  await signedIn(page, {
    ...SPACES,
    'GET /workspaces/w-2/members': (route) => ok(members)(route),
    'POST /me/deletion': (route) => {
      members = [ME, { ...BETO, leaving: true }, CARLA];
      return problem(422, 'NEW_OWNER_LEAVING', 'Beto también va a eliminar su cuenta')(route);
    },
  });
  await page.goto('/settings/delete-account');
  const beto = page.getByRole('radio', { name: 'Pasarlo a Beto' });
  await beto.check();
  await page.getByLabel('Tu contraseña').fill('MiClave2026');
  await page.getByRole('button', { name: 'Eliminar mi cuenta' }).click();
  await expect(
    page.getByText('No puede recibirlo: también va a eliminar su cuenta.'),
  ).toBeVisible();
  await expect(beto).toBeDisabled();
  await expect(page.getByRole('radio', { name: 'Pasarlo a Carla' })).toBeEnabled();
  await expectSound(page);
  // Lo elegido antes ya no vale
  await page.getByRole('button', { name: 'Eliminar mi cuenta' }).click();
  await expect(page.getByText('Falta elegir qué hacer con «Hogar».')).toBeVisible();
});

test('antes de irse descarga los movimientos de cada espacio suyo', async ({ page }) => {
  const asked: { space?: string; days: number }[] = [];
  await signedIn(page, {
    ...SPACES,
    'GET /reports/export.csv': async (route) => {
      const { searchParams } = new URL(route.request().url());
      const [from, to] = ['from', 'to'].map((name) => Date.parse(searchParams.get(name) ?? ''));
      asked.push({
        space: route.request().headers()['x-workspace-id'],
        days: Math.round((to - from) / 864e5),
      });
      await route.fulfill({ contentType: 'text/csv', body: 'fecha,nota\n2026-12-01,Café' });
    },
  });
  await page.goto('/settings/delete-account');
  await expect(page.getByRole('button', { name: /^Descargar/ })).toHaveCount(2);
  const file = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Descargar «Hogar»' }).click();
  const saved = await file;
  expect(saved.suggestedFilename()).toBe('Hogar - movimientos.csv');
  expect(readFileSync(await saved.path(), 'utf8')).toContain('Café');
  await expect(page.getByText('Descargado: «Hogar».')).toBeVisible();
  expect(asked).toHaveLength(1);
  expect(asked[0].space).toBe('w-2');
  // Diez años, lo máximo que admite el servidor
  expect(asked[0].days).toBeGreaterThan(3640);
  expect(asked[0].days).toBeLessThan(3660);
});

test('sola en sus espacios no tiene que decidir nada', async ({ page }) => {
  await signedIn(page);
  await page.goto('/settings/delete-account');
  await expect(page.getByLabel('Tu contraseña')).toBeVisible();
  await expect(page.getByRole('radio')).toHaveCount(2);
  await expect(page.getByRole('radio', { name: /^Borrarlo/ })).toBeChecked();
  await page.getByRole('button', { name: 'Eliminar mi cuenta' }).click();
  await expect(page.getByText('Escribe tu contraseña.')).toBeVisible();
  await expectSound(page);
});

test('quien ya lo pidió solo puede recuperarla, y al hacerlo vuelve en todas las pestañas', async ({
  context,
}) => {
  const [page, other] = [await context.newPage(), await context.newPage()];
  let kept = 0;
  for (const one of [page, other]) {
    await signedIn(one, {
      'POST /auth/refresh': ok({ ...TOKENS, user: LEAVING }),
      'DELETE /me/deletion': (route) => {
        kept++;
        return ok(PERSON)(route);
      },
    });
    for (const path of [
      '/summary',
      '/settings',
      '/settings/delete-account',
      '/welcome',
      '/invitations',
      '/login',
    ]) {
      await one.goto(path);
      await expect(one).toHaveURL('/recover-account');
    }
    await expect(
      one.getByRole('heading', { name: 'Tu cuenta se eliminará el 9 ene' }),
    ).toBeVisible();
    await expect(one.getByRole('navigation')).toHaveCount(0);
    await expect(one.getByRole('button', { name: 'Descargar «Mis finanzas»' })).toBeVisible();
    // Aún puede cambiar qué pasa con su espacio
    await expect(one.getByRole('radio', { name: 'Pasarlo a alguien de fuera' })).toBeVisible();
  }
  await expectSound(page);
  await page.getByRole('button', { name: 'Recuperar mi cuenta' }).click();
  await expect(page.getByText('Recuperaste tu cuenta. Todo está como lo dejaste.')).toBeVisible();
  for (const one of [page, other]) {
    await expect(one).toHaveURL('/summary');
  }
  expect(kept).toBe(1);
});

test('al recuperarla, sus espacios ya no dicen que se borran', async ({ page }) => {
  let space: object = { ...WORKSPACE, deletionAt: AT, deletionReason: 'ACCOUNT' };
  await signedIn(page, {
    'POST /auth/refresh': ok({ ...TOKENS, user: LEAVING }),
    'GET /workspaces': (route) => ok([space])(route),
    'DELETE /me/deletion': (route) => {
      space = WORKSPACE;
      return ok(PERSON)(route);
    },
  });
  await page.goto('/recover-account');
  await page.getByRole('button', { name: 'Recuperar mi cuenta' }).click();
  await expect(page).toHaveURL('/summary');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByRole('complementary')).toHaveCount(0);
});

test('sin haberlo pedido no hay nada que recuperar', async ({ page }) => {
  await signedIn(page);
  await page.goto('/recover-account');
  await expect(page).toHaveURL('/summary');
  await page.evaluate(() => localStorage.clear());
  await page.goto('/recover-account');
  await expect(page).toHaveURL('/login');
});

test('si no se pudo recuperar, se dice; y puede volver a salir', async ({ page }) => {
  await signedIn(page, {
    'POST /auth/refresh': ok({ ...TOKENS, user: LEAVING }),
    'DELETE /me/deletion': problem(500, 'INTERNAL_ERROR', 'Algo falló'),
    'POST /auth/logout': ok(),
  });
  await page.goto('/summary');
  await page.getByRole('button', { name: 'Recuperar mi cuenta' }).click();
  await expect(page.getByRole('alert').first()).toContainText('r-1');
  await expect(page.getByRole('button', { name: 'Recuperar mi cuenta' })).toBeVisible();
  await expectSound(page);
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(page).toHaveURL('/login');
});

test('los demás miembros saben cuándo se borra el espacio', async ({ page }) => {
  await signedIn(page, { 'GET /workspaces': ok([{ ...WORK, id: 'w-1', deletionAt: AT }]) });
  await page.goto('/summary');
  const notice = page.getByRole('complementary', { name: 'Este espacio se borrará' });
  await expect(notice).toContainText('«Oficina» se borrará para todos el 9 ene');
  await expect(notice.getByRole('link', { name: 'Ir a Reportes' })).toBeVisible();
  await expectSound(page);
});

test('si la persona elegida se fue, avisa y deja elegir a otra sin mover la fecha', async ({
  page,
}) => {
  let spaces: object[] = [WORKSPACE, { ...HOME, deletionAt: AT, deletionReason: 'NEW_OWNER_LEFT' }];
  let sent: unknown;
  await signedIn(page, {
    ...SPACES,
    'POST /auth/refresh': ok({ ...TOKENS, user: LEAVING }),
    'GET /workspaces': (route) => ok(spaces)(route),
    'GET /workspaces/w-2/members': ok([ME, CARLA]),
    'POST /me/deletion': (route) => {
      sent = route.request().postDataJSON();
      spaces = [WORKSPACE, HOME];
      return ok(LEAVING)(route);
    },
  });
  await page.goto('/summary');
  const notice = page.getByText('La persona a la que ibas a pasar «Hogar»');
  await expect(notice).toContainText(
    '«Hogar» no lo quiso, salió del espacio o también va a eliminar su cuenta',
  );
  await expect(notice).toContainText('se borrará para todos el 9 ene');
  await expectSound(page);
  await page.getByRole('radio', { name: 'Pasarlo a Carla' }).check();
  await page.getByLabel('Tu contraseña').fill('MiClave2026');
  await page.getByRole('button', { name: 'Guardar lo elegido' }).click();
  await expect(page.getByText('Guardado. La fecha no cambia.')).toBeVisible();
  expect(sent).toMatchObject({ spaces: [{ workspaceId: 'w-2', newOwnerId: 'p-3' }] });
  await expect(notice).toHaveCount(0);
  // Sigue aquí, por si quiere cambiar algo más, y lo elegido no queda a medias
  await expect(page).toHaveURL('/recover-account');
  await expect(page.getByLabel('Tu contraseña')).toHaveValue('');
});

test('un espacio que ya se iba a borrar no pide decidir', async ({ page }) => {
  await signedIn(page, {
    ...SPACES,
    'GET /workspaces': ok([WORKSPACE, { ...HOME, deletionAt: AT, deletionReason: 'SPACE' }]),
  });
  await page.goto('/settings/delete-account');
  await expect(page.getByText('«Mis finanzas» y «Hogar»')).toBeVisible();
  await expect(page.getByRole('group')).toHaveCount(1);
  await expect(page.getByRole('group', { name: 'Hogar' })).toHaveCount(0);
});

test('se lo puede pasar a alguien de fuera, también lo que solo usa ella', async ({ page }) => {
  let sent: unknown;
  let answer = problem(422, 'INVITATION_NOT_SENT', 'No pudimos enviar la invitación');
  await signedIn(page, {
    ...SPACES,
    'POST /me/deletion': (route) => {
      sent = route.request().postDataJSON();
      return answer(route);
    },
  });
  await page.goto('/settings/delete-account');
  const home = page.getByRole('group', { name: '«Hogar»' });
  const mine = page.getByRole('group', { name: '«Mis finanzas»' });
  const erased = page.getByText('Se borrará con todo lo que contiene:');
  await expect(erased).toBeVisible();
  await expect(page.getByLabel('Correo de la persona')).toHaveCount(0);
  await home.getByRole('radio', { name: 'Pasarlo a alguien de fuera' }).check();
  await mine.getByRole('radio', { name: 'Pasarlo a alguien de fuera' }).check();
  await expect(erased).toHaveCount(0);
  await expectSound(page);

  await page.getByLabel('Tu contraseña').fill('MiClave2026');
  const submit = page.getByRole('button', { name: 'Eliminar mi cuenta' });
  await submit.click();
  await expect(page.getByText('«Mis finanzas»: Escribe el correo')).toBeVisible();
  await mine.getByLabel('Correo de la persona').fill(PERSON.email.toUpperCase());
  await expect(page.getByText('«Mis finanzas»: Ese es tu correo.')).toBeVisible();
  await mine.getByLabel('Correo de la persona').fill('eva@correo.com');
  await home.getByLabel('Correo de la persona').fill('BETO@correo.com');
  await expect(page.getByText('«Hogar»: Esa persona ya está en el espacio')).toBeVisible();
  await home.getByLabel('Correo de la persona').fill(' dani@correo.com ');
  expect(sent).toBeUndefined();

  // Si el correo no salió no se perdió nada, y lo escrito sigue
  await submit.click();
  await expect(page.getByText('No pudimos enviar la invitación')).toBeVisible();
  await expect(home.getByLabel('Correo de la persona')).toHaveValue('dani@correo.com');
  answer = ok(LEAVING);
  await submit.click();
  await expect(page).toHaveURL('/login');
  expect(sent).toEqual({
    password: 'MiClave2026',
    spaces: [
      { workspaceId: 'w-1', action: 'INVITE', email: 'eva@correo.com' },
      { workspaceId: 'w-2', action: 'INVITE', email: 'dani@correo.com' },
    ],
  });
});

test('mientras no acepte, lo dice; y no se da por hecho que se borra', async ({ page }) => {
  const waiting = { deletionAt: AT, deletionReason: 'NEW_OWNER_PENDING' };
  await signedIn(page, {
    ...SPACES,
    'POST /auth/refresh': ok({ ...TOKENS, user: LEAVING }),
    'GET /workspaces': ok([{ ...WORKSPACE, ...waiting }]),
  });
  await page.goto('/recover-account');
  await expect(
    page.getByText('Invitaste a alguien a quedarse con «Mis finanzas» y aún no acepta.'),
  ).toContainText('antes del 9 ene');
  await expect(page.getByRole('radio', { name: /^Borrarlo/ })).not.toBeChecked();
  await expectSound(page);
});

test('los demás miembros saben que quizá alguien se lo quede', async ({ page }) => {
  await signedIn(page, {
    'GET /workspaces': ok([
      { ...WORK, id: 'w-1', deletionAt: AT, deletionReason: 'NEW_OWNER_PENDING' },
    ]),
  });
  await page.goto('/summary');
  await expect(page.getByRole('complementary')).toContainText(
    'No se borrará si la persona a la que invitó acepta quedárselo.',
  );
});

test('todos los espacios a la misma persona, sin ir uno a uno', async ({ page }) => {
  let sent: unknown;
  await signedIn(page, {
    ...SPACES,
    'GET /workspaces/w-2/members': ok([ME, BETO, { ...CARLA, leaving: true }]),
    'POST /me/deletion': (route) => {
      sent = route.request().postDataJSON();
      return ok(LEAVING)(route);
    },
  });
  await page.goto('/settings/delete-account');
  const all = page.getByRole('region', { name: '¿Todos para la misma persona?' });
  const email = all.getByLabel('Correo de la nueva persona dueña');
  const give = all.getByRole('button', { name: 'Pasarle todos' });
  await expect(all.getByRole('alert')).toHaveCount(0);
  await give.click();
  await expect(all.getByText('Escribe el correo de la persona')).toBeVisible();
  await email.fill(PERSON.email);
  await expect(all.getByText('Ese es tu correo.')).toBeVisible();
  await email.fill(CARLA.email);
  await expect(all.getByText('Esa persona también va a eliminar su cuenta.')).toBeVisible();
  await expectSound(page);

  // De fuera: invitación en todos. «Entrar» en el campo no elimina la cuenta
  await page.getByLabel('Tu contraseña').fill('MiClave2026');
  await email.fill('eva@correo.com');
  await email.press('Enter');
  const given = all.getByText('«Mis finanzas» y «Hogar» pasarán a eva@correo.com.');
  await expect(given).toBeVisible();
  await expect(page.getByLabel('Correo de la persona')).toHaveCount(2);
  await expect(page.getByText('Se borrará con todo lo que contiene:')).toHaveCount(0);
  expect(sent).toBeUndefined();
  await expectSound(page);

  // Si cambia uno, ya no dice que van todos
  await page
    .getByRole('group', { name: '«Hogar»' })
    .getByRole('radio', { name: /^Borrarlo/ })
    .check();
  await expect(given).toHaveCount(0);

  // A quien ya es miembro de uno se le pasa ese sin invitarla
  await email.fill('BETO@correo.com');
  await give.click();
  await expect(page.getByRole('radio', { name: 'Pasarlo a Beto' })).toBeChecked();
  await page.getByRole('button', { name: 'Eliminar mi cuenta' }).click();
  await expect(page).toHaveURL('/login');
  expect(sent).toEqual({
    password: 'MiClave2026',
    spaces: [
      { workspaceId: 'w-1', action: 'INVITE', email: 'BETO@correo.com' },
      { workspaceId: 'w-2', action: 'TRANSFER', newOwnerId: 'p-2' },
    ],
  });
});

test('con un solo espacio no se ofrece pasar todos', async ({ page }) => {
  await signedIn(page);
  await page.goto('/settings/delete-account');
  await expect(page.getByLabel('Tu contraseña')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Pasarle todos' })).toHaveCount(0);
});
