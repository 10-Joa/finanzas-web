import AxeBuilder from '@axe-core/playwright';
import { Page, Route, expect } from '@playwright/test';

export const PERSON = {
  id: 'p-1',
  email: 'ana@correo.com',
  name: 'Ana',
  locale: 'es-PE',
  emailVerified: true,
};
const WORKSPACE = {
  id: 'w-1',
  name: 'Mis finanzas',
  baseCurrency: 'PEN',
  timezone: 'America/Lima',
  weekStartsOn: 'MONDAY',
  cardAccountingMode: 'ON_PAYMENT',
  enabledModules: ['INSTALLMENTS', 'SAVINGS', 'PROJECTS', 'REPORTS'],
  role: 'OWNER',
};
export const TOKENS = { accessToken: 'a', refreshToken: 'r', expiresIn: 900, user: PERSON };

export type Answer = (route: Route) => Promise<void>;
export const ok =
  (json: unknown = null, status = 200): Answer =>
  (route) =>
    json === null ? route.fulfill({ status: 204 }) : route.fulfill({ status, json });
export const problem =
  (status: number, code: string, detail: string, headers: Record<string, string> = {}): Answer =>
  (route) =>
    route.fulfill({
      status,
      headers: { 'content-type': 'application/problem+json', ...headers },
      body: JSON.stringify({ title: code, status, code, detail, requestId: 'r-1' }),
    });

/** API simulado: `{ 'POST /auth/login': ok(TOKENS) }`. Lo que no se declara falla la prueba. */
export async function api(page: Page, answers: Record<string, Answer> = {}): Promise<void> {
  const all: Record<string, Answer> = {
    'POST /auth/refresh': ok(TOKENS),
    'GET /workspaces': ok([WORKSPACE]),
    ...answers,
  };
  await page.route('**/api/v1/**', (route) => {
    const request = route.request();
    const name = `${request.method()} ${new URL(request.url()).pathname.replace('/api/v1', '')}`;
    if (!(name in all)) throw new Error(`Petición sin respuesta en la prueba: ${name}`);
    return all[name](route);
  });
}

/** Como quien ya había entrado antes en este navegador. */
export async function signedIn(page: Page, answers: Record<string, Answer> = {}): Promise<void> {
  await api(page, answers);
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('listo')) {
      sessionStorage.setItem('listo', '1');
      localStorage.setItem('finanzas.refresh-token', 'r');
    }
  });
}

/** Accesible, sin desplazarse de lado y con controles de 44 px. */
export async function expectSound(page: Page): Promise<void> {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' ')}`)).toEqual([]);

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);

  for (const control of await page.locator('a:visible, button:visible, input:visible').all()) {
    const box = await control.boundingBox();
    expect(box?.height, await control.innerText()).toBeGreaterThanOrEqual(44);
  }
}
