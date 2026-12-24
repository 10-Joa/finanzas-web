import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, finalize, map, shareReplay, throwError } from 'rxjs';
import { TokenResponse } from '../../shared/api/models';
import { ApiError } from '../http/api-error';
import { API_URL } from '../http/api-url';
import { Session } from './session';

/** El servidor rechazó la sesión: hay que volver a entrar. Cualquier otro fallo (sin red, 500) la conserva. */
const SESSION_REJECTED = ['AUTH_REFRESH_INVALID', 'AUTH_ACCOUNT_DISABLED', 'VALIDATION_ERROR'];

/**
 * Renueva la sesión **una sola vez** aunque lo pidan varias peticiones a la vez. Es más que una optimización: el
 * servidor toma un refresh token usado dos veces por un robo y cierra todas las sesiones de la persona.
 */
@Injectable({ providedIn: 'root' })
export class TokenRefresher {
  private readonly http = inject(HttpClient);
  private readonly session = inject(Session);
  private readonly apiUrl = inject(API_URL);
  private inFlight: Observable<string> | null = null;

  /** Emite el access token nuevo. */
  refresh(): Observable<string> {
    if (this.inFlight) {
      return this.inFlight;
    }
    const refreshToken = this.session.refreshToken();
    if (!refreshToken) {
      return throwError(() => sessionExpired());
    }
    this.inFlight = this.http
      .post<TokenResponse>(`${this.apiUrl}/auth/refresh`, { refreshToken })
      .pipe(
        map((tokens) => {
          // Mientras respondía, la persona cerró sesión o entró con otra cuenta: esta respuesta ya no vale
          if (this.session.refreshToken() !== refreshToken) {
            throw sessionExpired();
          }
          this.session.open(tokens);
          return tokens.accessToken;
        }),
        catchError((error: unknown) => {
          if (
            error instanceof ApiError &&
            SESSION_REJECTED.includes(error.code) &&
            this.session.refreshToken() === refreshToken
          ) {
            this.session.close();
          }
          return throwError(() => error);
        }),
        finalize(() => (this.inFlight = null)),
        // refCount: false → si quien la pidió se va (cambia de pantalla), la renovación termina igual
        shareReplay({ bufferSize: 1, refCount: false }),
      );
    return this.inFlight;
  }
}

function sessionExpired(): ApiError {
  return new ApiError('Tu sesión terminó. Vuelve a entrar.', 401, 'AUTH_REFRESH_INVALID');
}
