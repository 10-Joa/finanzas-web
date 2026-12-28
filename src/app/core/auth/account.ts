import { HttpContext } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom, throwError, timeout } from 'rxjs';
import { Api } from '../../shared/api/api';
import {
  cancelAccountDeletion,
  changePassword,
  login,
  logout,
  register,
  requestAccountDeletion,
  updateAppearance,
  updateMe,
} from '../../shared/api/functions';
import {
  AccentColor,
  AccountDeletionRequest,
  LoginRequest,
  RegisterRequest,
} from '../../shared/api/models';
import { ApiError, networkError } from '../http/api-error';
import { AppLanguage } from './app-language';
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
  private readonly language = inject(AppLanguage);

  private readonly leaving = signal(false);

  /** Se está cerrando la sesión. */
  readonly signingOut = this.leaving.asReadonly();

  async login(credentials: LoginRequest): Promise<void> {
    const tokens = await firstValueFrom(this.api.invoke(login, { body: credentials }));
    this.session.open(tokens);
    await this.language.follow();
  }

  /** La cuenta guarda el idioma en que está la app (`Accept-Language`). Nace sin espacio: cada quien crea el suyo, o entra al de quien lo invitó. */
  async register(person: Pick<RegisterRequest, 'name' | 'email' | 'password'>): Promise<void> {
    const body = { ...person, createWorkspace: false };
    const tokens = await firstValueFrom(this.api.invoke(register, { body }));
    this.session.open(tokens);
  }

  async rename(name: string): Promise<void> {
    const user = await firstValueFrom(this.api.invoke(updateMe, { body: { name } }));
    this.session.rename(user.name);
  }

  /** El color de la app, en todos sus equipos. */
  async paint(accentColor: AccentColor): Promise<void> {
    const user = await firstValueFrom(this.api.invoke(updateAppearance, { body: { accentColor } }));
    this.session.paint(user.accentColor);
  }

  /** La primera vez el servidor cierra todas las sesiones, también esta. Después solo cambia lo elegido. */
  async requestDeletion(body: AccountDeletionRequest): Promise<void> {
    const again = !!this.session.user()?.deletionAt;
    await firstValueFrom(this.api.invoke(requestAccountDeletion, { body }));
    if (!again) {
      this.session.close('person');
    }
  }

  /** `prepare`: lo que debe estar al día antes de volver a la app. */
  async recover(prepare: () => Promise<void>): Promise<void> {
    await firstValueFrom(this.api.invoke(cancelAccountDeletion));
    await prepare();
    this.session.cancelDeletion();
  }

  /** En este navegador se cierra siempre, aunque el servidor no responda. */
  async signOut(): Promise<void> {
    if (this.leaving()) {
      return;
    }
    this.leaving.set(true);
    await this.lock.run(async () => {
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
        this.leaving.set(false);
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
