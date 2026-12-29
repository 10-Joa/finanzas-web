import { HttpClient, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { Injectable, InjectionToken, inject, signal } from '@angular/core';
import { Observable, defer, firstValueFrom, from, of, switchMap, tap, timeout } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiError, networkError } from './api-error';
import { API_URL, apiPath } from './api-url';
import { siteReachable } from './own-site';

export const WAKE_URL = new InjectionToken<string | null>('WAKE_URL', {
  providedIn: 'root',
  factory: () => environment.wakeUrl,
});

/** Render duerme el servidor a los 15 minutos sin uso. Con margen, desde los 10 se comprueba antes de pedir nada. */
const AWAKE_FOR = 10 * 60_000;
/** Despertar y arrancar suele llevar unos 2 minutos. */
const GIVE_UP_AFTER = 5 * 60_000;
const ATTEMPT_LIMIT = 30_000;
const PAUSE = 3_000;
const NOTICE_AFTER = 3_000;
const NO_ANSWER = [0, 502, 503, 504];

/**
 * Espera a que el servidor despierte **antes** de enviar nada. Sin esto, renovar la sesión se cortaría y se repetiría a
 * ciegas, y el servidor puede tomar un refresh token repetido por un robo. Preguntar si está vivo no cambia nada.
 */
@Injectable({ providedIn: 'root' })
export class ServerWake {
  private readonly http = inject(HttpClient);
  private readonly url = inject(WAKE_URL);
  private lastAnswer: number | null = null;
  private waking: Promise<void> | null = null;

  /** Está tardando: hay que decirlo en pantalla. */
  readonly slow = signal(false);

  /** Emite una vez cuando se puede pedir, o falla como un corte de red. */
  ready(): Observable<void> {
    return defer(() => {
      const url = this.url;
      if (url === null || (this.lastAnswer !== null && Date.now() - this.lastAnswer < AWAKE_FOR)) {
        return of(undefined);
      }
      this.waking ??= this.wake(url).finally(() => {
        this.waking = null;
      });
      return from(this.waking);
    });
  }

  answered(): void {
    this.lastAnswer = Date.now();
  }

  unanswered(): void {
    this.lastAnswer = null;
  }

  private async wake(url: string): Promise<void> {
    const start = Date.now();
    const notice = setTimeout(() => {
      this.slow.set(true);
    }, NOTICE_AFTER);
    try {
      while (!(await this.isAwake(url))) {
        // Sin red no hay nada que esperar, y `onLine` no siempre lo sabe
        if (!navigator.onLine || Date.now() - start > GIVE_UP_AFTER || !(await siteReachable())) {
          throw networkError();
        }
        await new Promise((resolve) => setTimeout(resolve, PAUSE));
      }
      this.answered();
    } finally {
      clearTimeout(notice);
      this.slow.set(false);
    }
  }

  private async isAwake(url: string): Promise<boolean> {
    try {
      await firstValueFrom(
        this.http.get(url, { responseType: 'text' }).pipe(timeout(ATTEMPT_LIMIT)),
      );
      return true;
    } catch {
      return false;
    }
  }
}

export const wakeInterceptor: HttpInterceptorFn = (req, next) => {
  if (apiPath(req, inject(API_URL)) === null) {
    return next(req);
  }
  const server = inject(ServerWake);
  return server.ready().pipe(
    switchMap(() => next(req)),
    tap({
      next: (event) => {
        if (event instanceof HttpResponse) server.answered();
      },
      error: (error: unknown) => {
        if (error instanceof ApiError && NO_ANSWER.includes(error.status)) server.unanswered();
      },
    }),
  );
};
