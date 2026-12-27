import { expect, test } from '@playwright/test';
import { PERSON, WORKSPACE, expectSound, ok, problem, signedIn } from './support';

const HOME = { ...WORKSPACE, id: 'w-2', name: 'Hogar' };
const WORK = { ...WORKSPACE, id: 'w-3', name: 'Oficina', role: 'EDITOR' };
const ME = { userId: PERSON.id, name: 'Ana', email: PERSON.email, role: 'OWNER' };
const BETO = { userId: 'p-2', name: 'Beto', email: 'beto@correo.com', role: 'VIEWER' };
const AT = '2027-01-09T17:00:00Z';
const GOING = { ...HOME, deletionAt: AT, deletionReason: 'SPACE' };
const SPACES = {
  'GET /workspaces': ok([HOME, WORKSPACE, WORK]),
  'GET /workspaces/w-2/members': ok([ME, BETO]),
  'GET /workspaces/w-2/invitations': ok([]),
};

test('eliminar un espacio: exige decidir y la contraseña, y se puede conservar', async ({
  page,
}) => {
  const sent: unknown[] = [];
  await signedIn(page, {
    ...SPACES,
    'POST /workspaces/w-2/deletion': (route) => {
      sent.push(route.request().postDataJSON());
      return ok(GOING)(route);
    },
    'DELETE /workspaces/w-2/deletion': ok(HOME),
  });
  await page.goto('/settings');
  await expectSound(page);
  await page.getByRole('link', { name: 'Eliminar Hogar' }).click();
  await expect(page.getByRole('heading', { name: 'Eliminar «Hogar»' })).toBeVisible();
  await expect(page.getByRole('radio', { checked: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Descargar «Hogar»' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Eliminar el espacio' })).toHaveClass(/danger/);
  await expectSound(page);

  const submit = page.getByRole('button', { name: 'Eliminar el espacio' });
  await page.getByLabel('Tu contraseña').fill('MiClave2026');
  await submit.click();
  await expect(page.getByText('Falta elegir si lo pasas o lo borras.')).toBeVisible();
  expect(sent).toEqual([]);
  await page.getByRole('radio', { name: 'Borrarlo para todos' }).check();
  await submit.click();
  await expect(page).toHaveURL('/settings');
  expect(sent).toEqual([{ password: 'MiClave2026' }]);

  const notice = page.getByRole('complementary', { name: 'Este espacio se borrará' });
  await expect(notice).toContainText('«Hogar» se borrará para todos el 9 ene');
  await expect(page.getByRole('link', { name: 'Eliminar Hogar' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '+ Invitar' })).toHaveCount(0);
  await expect(page.getByText('nadie más puede entrar a este espacio')).toBeVisible();
  await expectSound(page);
  await notice.getByRole('button', { name: 'Conservar el espacio' }).click();
  await expect(page.getByText('«Hogar» se queda. No se borró nada.')).toBeVisible();
  await expect(notice).toHaveCount(0);
  await expect(page.getByRole('button', { name: '+ Invitar' })).toBeVisible();
});

test('pasar un espacio es en el momento y quien lo pasa sale', async ({ page }) => {
  let sent: unknown;
  await signedIn(page, {
    ...SPACES,
    'POST /workspaces/w-2/transfer': (route) => {
      sent = route.request().postDataJSON();
      return ok(undefined, 204)(route);
    },
  });
  await page.goto('/settings/delete-space/w-2');
  await page.getByRole('radio', { name: 'Pasarlo a Beto' }).check();
  await expect(page.getByText('Será su dueño desde este momento y tú saldrás.')).toBeVisible();
  await page.getByLabel('Tu contraseña').fill('MiClave2026');
  await page.getByRole('button', { name: 'Pasar a Beto' }).click();
  await expect(page).toHaveURL('/summary');
  await expect(page.getByText('«Hogar» ahora es de Beto.')).toBeVisible();
  expect(sent).toEqual({ password: 'MiClave2026', newOwnerId: 'p-2' });
});

test('si esa persona ya salió, se vuelve a preguntar', async ({ page }) => {
  let members = [ME, BETO];
  await signedIn(page, {
    ...SPACES,
    'GET /workspaces/w-2/members': (route) => ok(members)(route),
    'POST /workspaces/w-2/transfer': (route) => {
      members = [ME];
      return problem(404, 'MEMBER_NOT_FOUND', 'Esa persona no es miembro del espacio')(route);
    },
  });
  await page.goto('/settings/delete-space/w-2');
  await page.getByRole('radio', { name: 'Pasarlo a Beto' }).check();
  await page.getByLabel('Tu contraseña').fill('MiClave2026');
  await page.getByRole('button', { name: 'Pasar a Beto' }).click();
  await expect(page.getByRole('radio', { name: 'Pasarlo a Beto' })).toHaveCount(0);
  await expect(page.getByRole('radio', { name: /^Borrarlo/ })).toBeChecked();
  await expect(page.getByRole('button', { name: 'Eliminar el espacio' })).toBeVisible();
});

test('ni se pasa en el momento a quien también se va', async ({ page }) => {
  let members: object[] = [ME, BETO];
  await signedIn(page, {
    ...SPACES,
    'GET /workspaces/w-2/members': (route) => ok(members)(route),
    'POST /workspaces/w-2/transfer': (route) => {
      members = [ME, { ...BETO, leaving: true }];
      return problem(422, 'NEW_OWNER_LEAVING', 'Beto también va a eliminar su cuenta')(route);
    },
  });
  await page.goto('/settings/delete-space/w-2');
  await page.getByRole('radio', { name: 'Pasarlo a Beto' }).check();
  await page.getByLabel('Tu contraseña').fill('MiClave2026');
  await page.getByRole('button', { name: 'Pasar a Beto' }).click();
  await expect(page.getByRole('radio', { name: 'Pasarlo a Beto' })).toBeDisabled();
  // Sin nadie que lo reciba, hay que elegir otra cosa
  await page.getByRole('button', { name: 'Eliminar el espacio' }).click();
  await expect(page.getByText('Falta elegir si lo pasas o lo borras.')).toBeVisible();
});

test('el único espacio no se puede eliminar, y uno ajeno tampoco', async ({ page }) => {
  await signedIn(page, {
    ...SPACES,
    'GET /workspaces': ok([WORKSPACE, { ...WORK, deletionAt: AT }, GOING]),
  });
  await page.goto('/settings');
  // Los otros ya se van a borrar: no cuentan
  await expect(page.getByText('Es tu único espacio, y necesitas al menos uno')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Eliminar Mis finanzas' })).toHaveCount(0);
  await page.goto('/settings/delete-space/w-1');
  await expect(page.getByText('es tu único espacio, y necesitas al menos uno')).toBeVisible();
  await expect(page.getByLabel('Tu contraseña')).toHaveCount(0);
  await page.goto('/settings/delete-space/w-2');
  await expect(page.getByText('«Hogar» ya se va a borrar el 9 ene.')).toBeVisible();
  await page.goto('/settings/delete-space/w-3');
  await expect(page.getByText('Ese espacio no es tuyo o ya no existe.')).toBeVisible();
});

test('desde la lista de espacios se sale o se elimina sin cambiar de espacio', async ({ page }) => {
  let sent: unknown;
  await signedIn(page, {
    ...SPACES,
    'GET /workspaces/w-1/members': ok([ME]),
    'GET /me/invitations': ok([]),
    'POST /workspaces/w-3/leave': (route) => {
      sent = route.request().postDataJSON();
      return ok(undefined, 204)(route);
    },
  });
  await page.goto('/settings');
  const open = () =>
    page
      .getByRole('button', { name: /Espacio/ })
      .filter({ visible: true })
      .click();
  await open();
  await expectSound(page);
  const leave = page.getByRole('dialog').getByRole('button', { name: 'Salir de Oficina' });
  await expect(leave).toHaveCSS('border-top-width', '1px');
  if ((page.viewportSize()?.width ?? 0) >= 768) {
    // Al costado del nombre, no debajo
    const [name, button] = [
      await page.getByRole('dialog').getByRole('heading', { name: 'Oficina' }).boundingBox(),
      await leave.boundingBox(),
    ];
    expect(button?.x).toBeGreaterThan((name?.x ?? 0) + (name?.width ?? 0));
    expect(button?.y).toBeLessThan((name?.y ?? 0) + (name?.height ?? 0));
  }
  await leave.click();
  const dialog = page.getByRole('dialog', { name: 'Salir de «Oficina»' });
  await dialog.getByLabel('Tu contraseña').fill('MiClave2026');
  await dialog.getByRole('button', { name: 'Salir' }).click();
  await expect(page.getByText('Saliste de «Oficina».')).toBeVisible();
  expect(sent).toEqual({ password: 'MiClave2026' });
  // Sigue trabajando en el mismo
  await expect(page).toHaveURL('/settings');
  await expect(page.getByText('Espacio: Hogar', { exact: true })).toBeVisible();

  await open();
  await expect(page.getByRole('button', { name: /^Salir de/ })).toHaveCount(0);
  await page.getByRole('dialog').getByRole('link', { name: 'Eliminar Mis finanzas' }).click();
  await expect(page).toHaveURL('/settings/delete-space/w-1');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Eliminar «Mis finanzas»' })).toBeVisible();
});

test('los miembros saben que lo eliminó su dueño', async ({ page }) => {
  await signedIn(page, {
    'GET /workspaces': ok([{ ...WORK, id: 'w-1', deletionAt: AT, deletionReason: 'SPACE' }, HOME]),
  });
  await page.goto('/summary');
  const notice = page.getByRole('complementary', { name: 'Este espacio se borrará' });
  await expect(notice).toContainText('porque su dueño lo eliminó');
  await expect(notice.getByRole('button')).toHaveCount(0);
});

test('pasarlo a alguien de fuera: se invita y sigue siendo suyo hasta que acepte', async ({
  page,
}) => {
  const sent: unknown[] = [];
  const invitation = { id: 'i-1', email: 'eva@correo.com', role: 'OWNER', expiresAt: AT };
  let answer = problem(409, 'INVITATION_PENDING', 'Ya hay una invitación pendiente');
  await signedIn(page, {
    ...SPACES,
    'POST /workspaces/w-2/invitations': (route) => {
      sent.push(route.request().postDataJSON());
      return answer(route);
    },
  });
  await page.goto('/settings/delete-space/w-2');
  await page.getByRole('radio', { name: 'Pasarlo a alguien de fuera' }).check();
  await page.getByLabel('Tu contraseña').fill('MiClave2026');
  const send = page.getByRole('button', { name: 'Enviar la invitación' });
  // No borra nada: no va en rojo
  await expect(send).not.toHaveClass(/danger/);
  await send.click();
  await expect(page.getByText('Escribe el correo de la persona')).toBeVisible();
  expect(sent).toEqual([]);
  await expectSound(page);
  await page.getByLabel('Correo de la persona').fill('eva@correo.com ');
  await send.click();
  await expect(page.getByText('Ya hay una invitación pendiente')).toBeVisible();

  // Sin correo queda el enlace, una sola vez
  answer = ok({ ...invitation, link: 'http://x/invitations#token=abc', emailSent: false }, 201);
  await page.getByLabel('Correo de la persona').fill('eva@correo.com');
  await send.click();
  await expect(page.getByLabel(/^Comparte este enlace con eva@correo.com/)).toHaveValue(
    'http://x/invitations#token=abc',
  );
  await expectSound(page);
  await page.getByRole('link', { name: 'Listo' }).click();
  await expect(page.getByRole('link', { name: 'Eliminar Hogar' })).toBeVisible();

  answer = ok({ ...invitation, link: 'http://x', emailSent: true }, 201);
  await page.goto('/settings/delete-space/w-2');
  await page.getByRole('radio', { name: 'Pasarlo a alguien de fuera' }).check();
  await page.getByLabel('Correo de la persona').fill('eva@correo.com');
  await page.getByLabel('Tu contraseña').fill('MiClave2026');
  await send.click();
  await expect(page).toHaveURL('/settings');
  await expect(page.getByText('Invitación enviada a eva@correo.com.')).toBeVisible();
  expect(sent.at(-1)).toEqual({ email: 'eva@correo.com', role: 'OWNER', password: 'MiClave2026' });
});

test('si solo lo usa ella viene marcado borrarlo, y si alguien entró se vuelve a mirar', async ({
  page,
}) => {
  let members = [ME];
  await signedIn(page, {
    ...SPACES,
    'GET /workspaces/w-2/members': (route) => ok(members)(route),
    'POST /workspaces/w-2/invitations': problem(409, 'ALREADY_MEMBER', 'Ya es miembro'),
  });
  await page.goto('/settings/delete-space/w-2');
  await expect(page.getByText('Solo lo usas tú.')).toBeVisible();
  await expect(page.getByRole('radio', { name: /^Borrarlo/ })).toBeChecked();
  await page.getByRole('radio', { name: 'Pasarlo a alguien de fuera' }).check();
  await page.getByLabel('Correo de la persona').fill(BETO.email);
  await page.getByLabel('Tu contraseña').fill('MiClave2026');
  members = [ME, BETO];
  await page.getByRole('button', { name: 'Enviar la invitación' }).click();
  await expect(page.getByRole('radio', { name: 'Pasarlo a Beto' })).toBeVisible();
});
