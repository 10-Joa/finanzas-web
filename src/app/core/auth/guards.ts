import { inject } from '@angular/core';
import { CanActivateFn, RedirectCommand, Router, UrlTree } from '@angular/router';
import { SessionStarter } from './session-starter';

/** Solo con sesión. Sin ella lleva a Entrar y recuerda a dónde se iba. */
export const sessionGuard: CanActivateFn = async (_route, state) => {
  const router = inject(Router);
  const start = await inject(SessionStarter).start();
  if (start === 'failed') {
    return unavailable(router);
  }
  return start === 'open' || loginUrl(router, state.url);
};

/** Entrar, Crear cuenta y Recuperar contraseña: con una sesión abierta no tienen sentido. */
export const guestGuard: CanActivateFn = async (route) => {
  const router = inject(Router);
  const start = await inject(SessionStarter).start();
  if (start === 'failed') {
    return unavailable(router);
  }
  return start === 'closed' || returnUrl(router, route.queryParamMap.get('returnUrl'));
};

/** La dirección del navegador no cambia: al reintentar se sigue hacia donde se iba. */
function unavailable(router: Router): RedirectCommand {
  return new RedirectCommand(router.parseUrl('/unavailable'), { skipLocationChange: true });
}

export function loginUrl(router: Router, from: string | null): UrlTree {
  const queryParams = from && !['/', '/summary'].includes(from) ? { returnUrl: from } : {};
  return router.createUrlTree(['/login'], { queryParams });
}

/** A dónde ir tras entrar. Solo rutas de la app: viene en la dirección y cualquiera puede haberla escrito. */
export function returnUrl(router: Router, wanted: string | null): UrlTree {
  if (wanted && /^\/(?![/\\])/.test(wanted)) {
    try {
      return router.parseUrl(wanted);
    } catch {
      // Dirección mal formada
    }
  }
  return router.parseUrl('/');
}
