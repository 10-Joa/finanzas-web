import { expect, test } from '@playwright/test';
import { signedIn } from '../support';

/** Hace lo mismo que el de Vercel: vacía la cola y deja que `beforeSend` cambie la dirección antes de enviarla. */
const SCRIPT = `(() => {
  let before = (visit) => visit;
  window.sent = [];
  window.auto = !document.currentScript.dataset.disableAutoTrack;
  window.va = (kind, data) => {
    if (kind === 'beforeSend') { before = data; return; }
    const url = new URL(location.href);
    if (url.pathname !== data.path) { url.pathname = data.path; url.search = ''; }
    window.sent.push(before({ type: kind, url: url.href }).url);
  };
  (window.vaq ?? []).forEach((params) => window.va(...params));
})();`;

test('cuenta cada página por su nombre, sin identificadores ni lo que lleva la dirección', async ({
  page,
}) => {
  await page.route('**/actuator/health/liveness', (route) =>
    route.fulfill({ json: { status: 'UP' } }),
  );
  await page.route('**/_vercel/insights/script.js', (route) =>
    route.fulfill({ contentType: 'text/javascript', body: SCRIPT }),
  );
  await signedIn(page);
  const sent = () => page.evaluate(() => (window as { sent?: string[] }).sent ?? []);
  const site = 'http://localhost:4301';

  await page.goto('/reset-password?correo=ana#token=secreto');
  await expect.poll(sent).toEqual([`${site}/reset-password`]);

  await page.goto('/accounts/0190-secreto?mes=2026-12');
  await expect.poll(sent).toEqual([`${site}/accounts/:accountId`]);
  await page.locator('a[href="/summary"]:visible').first().click();
  await expect.poll(sent).toEqual([`${site}/accounts/:accountId`, `${site}/summary`]);

  expect(await page.evaluate(() => (window as { auto?: boolean }).auto)).toBe(false);
  expect(await page.evaluate(() => (window as { blocked?: string[] }).blocked)).toEqual([]);
});
