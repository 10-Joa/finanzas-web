import { HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { merge, switchMap, takeWhile, throwError, timer } from 'rxjs';
import { networkError } from './api-error';
import { API_URL, apiPath } from './api-url';

/** Con margen: un servidor dormido puede tardar casi un minuto en despertar. */
const LIMIT = 90_000;
/** Subir o bajar un archivo grande con mala red. */
const FILE_LIMIT = 300_000;
const WITH_FILES = /^\/(backups|imports)\b|\/cover$/;

/** Sin límite, con una red que no responde el formulario se quedaría en «Un momento…» y no se podría cerrar. */
export const timeoutInterceptor: HttpInterceptorFn = (req, next) => {
  const path = apiPath(req, inject(API_URL));
  if (path === null) {
    return next(req);
  }
  const limit = WITH_FILES.test(path) ? FILE_LIMIT : LIMIT;
  // No vale `timeout`: el primer aviso de una petición es que salió, no que respondieron
  return merge(
    next(req),
    timer(limit).pipe(switchMap(() => throwError(() => networkError()))),
  ).pipe(takeWhile((event) => !(event instanceof HttpResponse), true));
};
