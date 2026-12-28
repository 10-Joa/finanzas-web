import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Api } from '../../shared/api/api';
import { listWorkspaces } from '../../shared/api/functions';
import { ApiError } from '../http/api-error';
import { ActiveWorkspace } from '../workspace/active-workspace';
import { AppLanguage } from './app-language';
import { Session } from './session';
import { TokenRefresher } from './token-refresher';

/** `failed`: hay una sesión guardada, pero no se pudo comprobar (sin conexión, servidor caído). */
export type SessionStart = 'open' | 'closed' | 'failed';

/** Deja la app lista para mostrar datos: sesión recuperada y espacio elegido. */
@Injectable({ providedIn: 'root' })
export class SessionStarter {
  private readonly api = inject(Api);
  private readonly session = inject(Session);
  private readonly refresher = inject(TokenRefresher);
  private readonly workspace = inject(ActiveWorkspace);
  private readonly language = inject(AppLanguage);
  private running: Promise<SessionStart> | null = null;

  start(): Promise<SessionStart> {
    this.running ??= this.run().finally(() => {
      this.running = null;
    });
    return this.running;
  }

  private async run(): Promise<SessionStart> {
    try {
      if (!this.session.active()) {
        if (!this.session.refreshToken()) {
          return 'closed';
        }
        // La respuesta ya trae a la persona: no hace falta pedir `GET /me`
        await firstValueFrom(this.refresher.refresh());
        await this.language.follow();
      }
      if (!this.workspace.loaded()) {
        const person = this.session.user()?.id;
        const workspaces = await firstValueFrom(this.api.invoke(listWorkspaces));
        // Mientras respondía pudo cerrarse la sesión
        if (person && this.session.user()?.id === person) {
          this.workspace.show(workspaces);
        }
      }
      return this.session.active() ? 'open' : 'closed';
    } catch (error) {
      if (!(error instanceof ApiError)) {
        throw error;
      }
      return this.session.refreshToken() ? 'failed' : 'closed';
    }
  }
}
