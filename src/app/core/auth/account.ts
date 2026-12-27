import { HttpContext } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom, throwError, timeout } from 'rxjs';
import { Api } from '../../shared/api/api';
import { changePassword, login, logout, register, updateMe } from '../../shared/api/functions';
import { LoginRequest, RegisterRequest } from '../../shared/api/models';
import { ApiError, networkError } from '../http/api-error';
import { NO_RENEWAL } from './auth.interceptor';
import { Session } from './session';
import { SessionLock } from './session-lock';
import { TokenRefresher } from './token-refresher';

const LOGOUT_LIMIT = 10_000;

/** Lo que abre, cierra o reemplaza la sesión. */
@Injectable({ providedIn: 'root' })
export class Account {
  private readonly api = inject(Api);
  private readonly session = inject(Session);
  private readonly refresher = inject(TokenRefresher);
  private readonly lock = inject(SessionLock);
  private readonly created = signal(false);

  /** Acaba de crear su cuenta en esta pestaña: aún no configuró su espacio. */
  readonly isNew = this.created.asReadonly();

  async login(credentials: LoginRequest): Promise<void> {
    const tokens = await firstValueFrom(this.api.invoke(login, { body: credentials }));
    this.created.set(false);
    this.session.open(tokens);
  }

  async register(person: RegisterRequest): Promise<void> {
    const tokens = await firstValueFrom(this.api.invoke(register, { body: person }));
    this.created.set(true);
    this.session.open(tokens);
  }

  async rename(name: string): Promise<void> {
    const user = await firstValueFrom(this.api.invoke(updateMe, { body: { name } }));
    this.session.rename(user.name);
  }

  /** En este navegador se cierra siempre, aunque el servidor no responda. */
  signOut(): Promise<void> {
    return this.lock.run(async () => {
      try {
        await this.renewingIfExpired((context) =>
          firstValueFrom(
            this.api
              // El refresh token se lee en cada intento: si hubo que renovar, ya es otro
              .invoke(
                logout,
                { body: { refreshToken: this.session.refreshToken() ?? '' } },
                context,
              )
              .pipe(timeout({ first: LOGOUT_LIMIT, with: () => throwError(networkError) })),
          ),
        );
      } catch (error) {
        if (!(error instanceof ApiError)) {
          throw error;
        }
      } finally {
        this.session.close('person');
      }
    });
  }

  /**
   * El servidor cierra **todas** las sesiones, también esta, así que se vuelve a entrar con la contraseña nueva. Las demás
   * pestañas esperan su turno y reciben la sesión nueva. Devuelve `false` si se cambió pero no se pudo volver a entrar.
   */
  changePassword(currentPassword: string, newPassword: string): Promise<boolean> {
    return this.lock.run(async () => {
      const email = this.session.user()?.email ?? '';
      await this.renewingIfExpired((context) =>
        firstValueFrom(
          this.api.invoke(changePassword, { body: { currentPassword, newPassword } }, context),
        ),
      );
      try {
        await this.login({ email, password: newPassword });
        return true;
      } catch {
        this.session.close('person');
        return false;
      }
    });
  }

  /** Con el turno tomado no puede renovar el interceptor (pediría el mismo turno): se hace aquí. */
  private async renewingIfExpired(send: (context: HttpContext) => Promise<unknown>): Promise<void> {
    const context = () => new HttpContext().set(NO_RENEWAL, true);
    const sent = this.session.accessToken();
    try {
      await send(context());
    } catch (error) {
      if (!(error instanceof ApiError) || error.code !== 'AUTH_TOKEN_INVALID') {
        throw error;
      }
      await this.refresher.renew(sent);
      await send(context());
    }
  }
}
