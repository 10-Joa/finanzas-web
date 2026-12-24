import { Injectable } from '@angular/core';

/**
 * Dónde vive el refresh token. En F0 solo en memoria: al recargar la página se pierde la sesión.
 * F1 decide el almacén definitivo y basta con cambiar esta pieza (docs/02-PLAN.md, F1).
 */
@Injectable({ providedIn: 'root' })
export class RefreshTokenStore {
  private token: string | null = null;

  read(): string | null {
    return this.token;
  }

  write(token: string | null): void {
    this.token = token;
  }
}
