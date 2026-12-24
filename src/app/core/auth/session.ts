import { Injectable, computed, inject, signal } from '@angular/core';
import { TokenResponse, User } from '../../shared/api/models';
import { RefreshTokenStore } from './refresh-token-store';

/** Sesión de la persona en este navegador. El access token vive solo en memoria. */
@Injectable({ providedIn: 'root' })
export class Session {
  private readonly store = inject(RefreshTokenStore);
  private readonly token = signal<string | null>(null);
  private readonly currentUser = signal<User | null>(null);

  readonly accessToken = this.token.asReadonly();
  readonly user = this.currentUser.asReadonly();
  readonly active = computed(() => this.token() !== null);

  refreshToken(): string | null {
    return this.store.read();
  }

  open(tokens: TokenResponse): void {
    this.store.write(tokens.refreshToken);
    this.token.set(tokens.accessToken);
    if (tokens.user) {
      this.currentUser.set(tokens.user);
    }
  }

  close(): void {
    this.store.write(null);
    this.token.set(null);
    this.currentUser.set(null);
  }
}
