import AxeBuilder from '@axe-core/playwright';
import { Page, Route, expect } from '@playwright/test';

export const PERSON = {
  id: 'p-1',
  email: 'ana@correo.com',
  name: 'Ana',
  locale: 'es-PE',
  emailVerified: true,
  accentColor: 'GREEN',
};
export const WORKSPACE = {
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

const MEMBER = { userId: PERSON.id, name: PERSON.name, email: PERSON.email };
export const SESSION = {
  id: 's-1',
  current: true,
  device: 'Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/143.0 Safari/537.36',
  startedAt: '2026-12-20T10:00:00Z',
  lastUsedAt: '2026-12-22T19:30:00Z',
};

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
    'GET /me/invitations': ok([]),
    'GET /me/sessions': ok([SESSION]),
    'GET /workspaces/w-1/members': ok([{ ...MEMBER, role: 'OWNER' }]),
    'GET /workspaces/w-1/invitations': ok([]),
    'GET /accounts': ok([]),
    'GET /accounts/balances': ok([]),
    'GET /account-types': ok([]),
    'GET /categories': ok([]),
    'GET /transactions': ok({ items: [] }),
    'GET /exchange-rates': ok([]),
    'GET /projects': ok([]),
    'GET /savings/goals': ok([]),
    'GET /savings/contributions/totals': ok([]),
    'GET /savings/summary': ok({ totalSaved: 0, activeGoals: 0, goals: [] }),
    'GET /installment-plans': ok([]),
    'GET /recurring-rules': ok([]),
    'GET /reports/monthly': ok({ averageIncome: 0, averageExpense: 0, months: [] }),
    'GET /reports/by-category': ok({ rows: [] }),
    'GET /reports/weekly': ok({ weeks: [], days: [] }),
    'GET /reports/card-purchases-by-category': ok({ rows: [] }),
    'GET /budgets': ok([]),
    'GET /audit-log': ok({ items: [] }),
    'GET /reports/commitments': ok({ months: [] }),
    ...answers,
  };
  await page.addInitScript(() => {
    const blocked: string[] = [];
    Object.assign(window, { blocked });
    document.addEventListener('securitypolicyviolation', (event) => {
      blocked.push(`${event.effectiveDirective}: ${event.blockedURI}`);
    });
  });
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
  // Angular dibuja el marco y rellena sus textos un instante después: sin esperar, un botón aún puede estar vacío
  await expect(page.getByRole('heading').first()).toHaveText(/\S/);
  const { violations } = await new AxeBuilder({ page })
    // Las dibuja el navegador, y revisar una a una más de 400 zonas horarias agota el tiempo
    .exclude('option')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' ')}`)).toEqual([]);

  // Nada que la política de seguridad haya tenido que bloquear
  expect(await page.evaluate(() => (window as { blocked?: string[] }).blocked ?? [])).toEqual([]);

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);

  // En una casilla o una opción lo que se toca es su etiqueta entera
  const controls =
    'a:visible, button:visible, select:visible, input:not([type=checkbox], [type=radio]):visible, label:has([type=checkbox], [type=radio]):visible';
  for (const control of await page.locator(controls).all()) {
    const box = await control.boundingBox();
    expect(box?.height, await control.innerText()).toBeGreaterThanOrEqual(44);
  }
}
