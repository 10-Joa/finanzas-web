import { PUBLIC_ROUTES, WORKSPACE_ROUTES } from '../../shared/api/contract-routes';

const publicRoutes = PUBLIC_ROUTES.map(compile);
const workspaceRoutes = WORKSPACE_ROUTES.map(compile);

/** Operaciones que no llevan sesión (`security: []` en el contrato). */
export function isPublicRoute(method: string, path: string): boolean {
  return matches(publicRoutes, method, path);
}

/** Operaciones que exigen `X-Workspace-Id`. */
export function needsWorkspace(method: string, path: string): boolean {
  return matches(workspaceRoutes, method, path);
}

/** `GET /accounts/{accountId}` → expresión que reconoce esa ruta con cualquier id. */
function compile(route: string): RegExp {
  const escaped = route.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{[^}]+\}/g, '[^/]+');
  return new RegExp(`^${escaped}$`);
}

function matches(routes: RegExp[], method: string, path: string): boolean {
  return routes.some((route) => route.test(`${method} ${path}`));
}
