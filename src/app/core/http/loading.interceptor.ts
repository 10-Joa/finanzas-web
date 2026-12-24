import { HttpContextToken, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { finalize } from 'rxjs';
import { API_URL, apiPath } from './api-url';
import { LoadingTracker } from './loading-tracker';

/** Para peticiones de fondo (el simulador, la cola sin conexión) que no deben mostrar la barra. */
export const SILENT = new HttpContextToken<boolean>(() => false);

export const loadingInterceptor: HttpInterceptorFn = (req, next) => {
  if (apiPath(req, inject(API_URL)) === null || req.context.get(SILENT)) {
    return next(req);
  }
  const tracker = inject(LoadingTracker);
  tracker.start();
  return next(req).pipe(finalize(() => tracker.finish()));
};
