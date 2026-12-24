import { Injectable } from '@angular/core';

const KEY = 'finanzas.refresh-token';

/**
 * Dónde vive el refresh token: `localStorage`, para seguir dentro al cerrar el navegador y que lo compartan las pestañas
 * (docs/adr/0004). Si el navegador lo bloquea, queda en memoria y la sesión dura lo que dure la pestaña.
 */
@Injectable({ providedIn: 'root' })
export class RefreshTokenStore {
  private memory: string | null = null;

  read(): string | null {
    try {
      return localStorage.getItem(KEY) ?? this.memory;
    } catch {
      return this.memory;
    }
  }

  write(token: string | null): void {
    this.memory = null;
    try {
      if (token === null) {
        localStorage.removeItem(KEY);
      } else {
        localStorage.setItem(KEY, token);
      }
    } catch {
      this.memory = token;
    }
  }
}
