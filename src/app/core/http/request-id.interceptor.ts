import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { defer } from 'rxjs';
import { API_URL, apiPath } from './api-url';

export const REQUEST_ID_HEADER = 'X-Request-Id';

/** Un UUID por intento: `defer` hace que cada reintento lleve el suyo y se distinga en los logs. */
export const requestIdInterceptor: HttpInterceptorFn = (req, next) => {
  if (apiPath(req, inject(API_URL)) === null) {
    return next(req);
  }
  return defer(() => next(req.clone({ setHeaders: { [REQUEST_ID_HEADER]: crypto.randomUUID() } })));
};
