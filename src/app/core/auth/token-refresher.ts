import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import {
  Observable,
  defer,
  firstValueFrom,
  from,
  retry,
  switchMap,
  throwError,
  timeout,
  timer,
} from 'rxjs';
import { TokenResponse } from '../../shared/api/models';
import { ApiError, networkError } from '../http/api-error';
import { API_URL } from '../http/api-url';
import { ServerWake } from '../http/server-wake';
import { Session } from './session';
import { SessionLock } from './session-lock';
import { texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    yourSessionEndedSignIn: 'Tu sesión terminó. Vuelve a entrar.',
  },
  en: {
    yourSessionEndedSignIn: 'Your session expired. Sign in again.',
  },
});

/** El servidor rechazó la sesión: hay que volver a entrar. Cualquier otro fallo (sin red, 500) la conserva. */
const SESSION_REJECTED = ['AUTH_REFRESH_INVALID', 'AUTH_ACCOUNT_DISABLED', 'VALIDATION_ERROR'];

/**
 * El servidor acepta repetir una renovación durante 60 segundos, por si la respuesta se perdió. En el peor caso, tres
 * intentos de 15 s y las esperas de 1 y 3 s suman 49.
 */
const ATTEMPT_LIMIT = 15_000;
const RETRY_WAITS = [1_000, 3_000];
const NO_ANSWER = [0, 502, 503, 504];

/**
 * Renueva la sesión **una sola vez** aunque lo pidan varias peticiones o pestañas a la vez. Es más que una optimización:
 * renovar anula al instante el access token anterior, y el servidor toma un refresh token viejo por un robo.
 */
@Injectable({ providedIn: 'root' })
export class TokenRefresher {
  private readonly http = inject(HttpClient);
  private readonly session = inject(Session);
  private readonly lock = inject(SessionLock);
  private readonly apiUrl = inject(API_URL);
  private readonly server = inject(ServerWake);
  private inFlight: Promise<string> | null = null;

  /** Emite el access token nuevo. Al ser una promesa, termina aunque quien la pidió cambie de pantalla. */
  refresh(): Observable<string> {
    return defer(() => {
      if (!this.inFlight) {
        const stale = this.session.accessToken();
        // El turno se pide con el servidor ya despierto: si no, cerrar sesión esperaría minutos en otra pestaña
        this.inFlight = firstValueFrom(this.server.ready())
          .then(() => this.lock.run(() => this.renew(stale)))
          .finally(() => {
            this.inFlight = null;
          });
      }
      return from(this.inFlight);
    });
  }

  /** Solo para quien ya tiene el turno (`SessionLock`). `stale` es el access token que dejó de servir. */
  async renew(stale: string | null): Promise<string> {
    const current = this.session.accessToken();
    if (current && current !== stale) {
      return current; // Mientras se esperaba el turno, otra pestaña ya renovó y avisó
    }
    // Se lee ahora y no antes: otra pestaña pudo haberlo cambiado
    const refreshToken = this.session.refreshToken();
    if (!refreshToken) {
      this.session.close('server');
      throw sessionExpired();
    }
    try {
      const tokens = await firstValueFrom(this.request(refreshToken));
      // Mientras respondía, la persona cerró sesión: esta respuesta ya no vale
      if (this.session.refreshToken() !== refreshToken) {
        throw sessionExpired();
      }
      this.session.open(tokens);
      if (this.session.accessToken() !== tokens.accessToken) {
        throw sessionExpired(); // La sesión guardada era de otra persona: la petición en espera no debe repetirse
      }
      return tokens.accessToken;
    } catch (error) {
      if (
        error instanceof ApiError &&
        SESSION_REJECTED.includes(error.code) &&
        this.session.refreshToken() === refreshToken
      ) {
        this.session.close('server');
      }
      throw error;
    }
  }

  private request(refreshToken: string): Observable<TokenResponse> {
    // Fuera de los 15 s: despertar al servidor puede llevar minutos
    return this.server.ready().pipe(switchMap(() => this.send(refreshToken)));
  }

  private send(refreshToken: string): Observable<TokenResponse> {
    return this.http.post<TokenResponse>(`${this.apiUrl}/auth/refresh`, { refreshToken }).pipe(
      timeout({ first: ATTEMPT_LIMIT, with: () => throwError(networkError) }),
      retry({
        count: RETRY_WAITS.length,
        delay: (error: unknown, attempt) =>
          error instanceof ApiError && NO_ANSWER.includes(error.status)
            ? timer(RETRY_WAITS[attempt - 1])
            : throwError(() => error),
      }),
    );
  }
}

function sessionExpired(): ApiError {
  return new ApiError(TEXT.yourSessionEndedSignIn, 401, 'AUTH_REFRESH_INVALID');
}
