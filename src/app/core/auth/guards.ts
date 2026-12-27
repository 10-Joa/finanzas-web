import { inject } from '@angular/core';
import { CanActivateFn, RedirectCommand, Router, UrlTree } from '@angular/router';
import { LinkTokens } from './link-tokens';
import { Session } from './session';
import { SessionStarter } from './session-starter';

/** Solo con sesión. Sin ella lleva a Entrar y recuerda a dónde se iba. */
export const sessionGuard: CanActivateFn = async (_route, state) => {
  const router = inject(Router);
  const session = inject(Session);
  const start = await inject(SessionStarter).start();
  if (start === 'failed') {
    return unavailable(router);
  }
  return start === 'open' ? (leavingUrl(router, session) ?? true) : loginUrl(router, state.url);
};

/** Para recuperar la cuenta. Si no hay nada que recuperar, la página lleva a la app. */
export const leavingGuard: CanActivateFn = async () => {
  const router = inject(Router);
  const start = await inject(SessionStarter).start();
  return start === 'failed' ? unavailable(router) : start === 'open' || loginUrl(router, null);
};

/** Quien pidió eliminar su cuenta solo puede recuperarla: el servidor le niega lo demás. */
function leavingUrl(router: Router, session: Session): UrlTree | null {
  return session.user()?.deletionAt ? router.parseUrl('/recover-account') : null;
}

/** Entrar, Crear cuenta y Recuperar contraseña: con una sesión abierta no tienen sentido. */
export const guestGuard: CanActivateFn = async (route) => {
  const router = inject(Router);
  const start = await inject(SessionStarter).start();
  if (start === 'failed') {
    return unavailable(router);
  }
  return start === 'closed' || returnUrl(router, route.queryParamMap.get('returnUrl'));
};

/** Con sesión o sin ella, pero sabiendo cuál de las dos. */
export const anyoneGuard: CanActivateFn = async () => {
  const router = inject(Router);
  const session = inject(Session);
  return (await inject(SessionStarter).start()) === 'failed'
    ? unavailable(router)
    : (leavingUrl(router, session) ?? true);
};

/**
 * Páginas a las que llega un enlace de correo (`#token=…`): guarda el token y lo quita de la dirección, para que no quede
 * en el historial ni pase a `returnUrl`. En la ruta va antes que las demás guardas, con `runGuardsAndResolvers: 'always'`.
 */
export function linkGuard(kind: 'verification' | 'invitation'): CanActivateFn {
  return (route, state) => {
    const token = new URLSearchParams(route.fragment ?? '').get('token');
    if (!token) {
      return true;
    }
    const links = inject(LinkTokens);
    if (kind === 'verification') {
      links.keepVerification(token);
    } else {
      links.keepInvitation({ token, accept: false });
    }
    return new RedirectCommand(inject(Router).parseUrl(state.url.split('#', 1)[0]), {
      replaceUrl: true,
      onSameUrlNavigation: 'reload',
    });
  };
}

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
