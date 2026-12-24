import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, from, switchMap, throwError } from 'rxjs';
import { toApiError } from './api-error';
import { API_URL, apiPath } from './api-url';
import { REQUEST_ID_HEADER } from './request-id.interceptor';

/** Convierte cualquier fallo del API en `ApiError`. */
export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  if (apiPath(req, inject(API_URL)) === null) {
    return next(req);
  }
  return next(req).pipe(
    catchError((error: unknown) =>
      error instanceof HttpErrorResponse
        ? from(toApiError(error, req.headers.get(REQUEST_ID_HEADER))).pipe(
            switchMap((apiError) => throwError(() => apiError)),
          )
        : throwError(() => error),
    ),
  );
};
