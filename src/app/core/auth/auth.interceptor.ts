import { HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, switchMap, throwError } from 'rxjs';
import { ApiError } from '../http/api-error';
import { API_URL, apiPath } from '../http/api-url';
import { isPublicRoute } from '../http/contract-routes';
import { Session } from './session';
import { TokenRefresher } from './token-refresher';

/**
 * No se renueva sola: el cuerpo lleva el refresh token y, tras renovar, ya sería el anterior. El servidor respondería
 * 204 y la sesión nueva quedaría abierta. Quien cierre sesión renueva antes si hace falta (F1).
 */
const LOGOUT = '/auth/logout';

/** Pone el token y, si el servidor dice que ya no sirve, renueva la sesión y repite la petición una vez. */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const path = apiPath(req, inject(API_URL));
  if (path === null || isPublicRoute(req.method, path)) {
    return next(req);
  }
  const session = inject(Session);
  const refresher = inject(TokenRefresher);
  const sentToken = session.accessToken();

  return next(withToken(req, sentToken)).pipe(
    catchError((error: unknown) => {
      if (!isExpiredToken(error) || path === LOGOUT || !session.refreshToken()) {
        return throwError(() => error);
      }
      const current = session.accessToken();
      if (current && current !== sentToken) {
        // Otra petición ya renovó mientras esta iba de camino
        return next(withToken(req, current));
      }
      return refresher.refresh().pipe(switchMap((token) => next(withToken(req, token))));
    }),
  );
};

function withToken(req: HttpRequest<unknown>, token: string | null): HttpRequest<unknown> {
  return token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;
}

function isExpiredToken(error: unknown): boolean {
  return error instanceof ApiError && error.code === 'AUTH_TOKEN_INVALID';
}
