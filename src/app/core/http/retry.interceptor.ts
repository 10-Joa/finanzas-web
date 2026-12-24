import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { retry, throwError, timer } from 'rxjs';
import { ApiError } from './api-error';
import { API_URL, apiPath } from './api-url';

const MAX_RETRIES = 2;
const FIRST_DELAY_MS = 400;
/** Sin respuesta, o el proxy sin servidor detrás: puede ser pasajero. Un 500 o un 429 no se repiten. */
const TRANSIENT = [0, 502, 503, 504];

/** Repite solo las lecturas. Repetir una escritura podría duplicarla: de eso se ocupa `Idempotency-Key`. */
export const retryInterceptor: HttpInterceptorFn = (req, next) => {
  if (req.method !== 'GET' || apiPath(req, inject(API_URL)) === null) {
    return next(req);
  }
  return next(req).pipe(
    retry({
      count: MAX_RETRIES,
      delay: (error: unknown, attempt) =>
        error instanceof ApiError && TRANSIENT.includes(error.status)
          ? timer(FIRST_DELAY_MS * 2 ** (attempt - 1))
          : throwError(() => error),
    }),
  );
};
