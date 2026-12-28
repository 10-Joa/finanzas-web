import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Api } from '../../shared/api/api';
import {
  cancelWorkspaceDeletion,
  createInvitation,
  createWorkspace,
  leaveWorkspace,
  listWorkspaces,
  requestWorkspaceDeletion,
  restoreBackup,
  transferWorkspace,
  updateSettings,
} from '../../shared/api/functions';
import { RestoreBackup$Params } from '../../shared/api/fn/backups/restore-backup';
import {
  Member,
  RestoredWorkspace,
  Workspace,
  WorkspaceCreate,
  WorkspaceSettings,
} from '../../shared/api/models';
import { Toaster } from '../../shared/ui/toast';
import { Session } from '../auth/session';
import { ApiError } from '../http/api-error';
import { Once } from '../http/once';
import { ActiveWorkspace } from './active-workspace';
import { Value, texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    youLeft: (name: Value) => `Saliste de «${name}».`,
    nowBelongsTo: (name: Value, owner: Value) => `«${name}» ahora es de ${owner}.`,
    isLoadedYoureNowIn: (name: Value) => `«${name}» está cargado. Ya estás en él.`,
    isLoaded: (name: Value) => `«${name}» está cargado.`,
    youNoLongerBelongTo: (name: Value) => `Ya no perteneces a «${name}».`,
  },
  en: {
    youLeft: (name: Value) => `You left “${name}”.`,
    nowBelongsTo: (name: Value, owner: Value) => `“${name}” now belongs to ${owner}.`,
    isLoadedYoureNowIn: (name: Value) => `“${name}” has been restored, and you’re now in it.`,
    isLoaded: (name: Value) => `“${name}” has been restored.`,
    youNoLongerBelongTo: (name: Value) => `You’re no longer a member of “${name}”.`,
  },
});

/** Lo que cambia los espacios de la persona. */
@Injectable({ providedIn: 'root' })
export class Workspaces {
  private readonly api = inject(Api);
  private readonly active = inject(ActiveWorkspace);
  private readonly session = inject(Session);
  private readonly router = inject(Router);
  private readonly toaster = inject(Toaster);
  private refreshing: Promise<void> | null = null;
  /** Una copia grande puede terminar de cargarse aunque la red se corte antes de saberlo. */
  private readonly creating = this.once<Workspace>();
  private readonly restoring = this.once<RestoredWorkspace>();

  private once<T extends { id: string; name: string; role?: string }>() {
    return new Once<T | Workspace>(
      () => this.active.all(),
      () => firstValueFrom(this.api.invoke(listWorkspaces)),
    );
  }

  /** Cambia de espacio. Va al Resumen: la página abierta puede ser de algo que el otro espacio no tiene. */
  async open(workspace: Workspace): Promise<void> {
    this.active.select(workspace);
    await this.router.navigateByUrl('/summary');
  }

  async add(workspace: WorkspaceCreate): Promise<void> {
    this.active.select(
      await this.creating.create(
        () => firstValueFrom(this.api.invoke(createWorkspace, { body: workspace })),
        ({ name, role }) => role === 'OWNER' && name === workspace.name,
      ),
    );
  }

  /** El espacio nuevo empieza por elegir sus categorías. */
  async create(workspace: WorkspaceCreate): Promise<void> {
    await this.add(workspace);
    await this.router.navigateByUrl('/welcome/categories');
  }

  /** Solo se envía lo que cambia: el servidor conserva lo demás. */
  async save(workspaceId: string, changes: WorkspaceSettings): Promise<void> {
    this.active.update(
      await firstValueFrom(this.api.invoke(updateSettings, { workspaceId, body: changes })),
    );
  }

  async leave(workspace: Workspace, password: string): Promise<void> {
    await firstValueFrom(
      this.api.invoke(leaveWorkspace, { workspaceId: workspace.id, body: { password } }),
    );
    await this.forget(workspace, TEXT.youLeft(workspace.name));
  }

  /** El espacio sigue funcionando hasta la fecha que diga el servidor. */
  async requestDeletion({ id: workspaceId }: Workspace, password: string): Promise<void> {
    const body = { password };
    this.active.update(
      await firstValueFrom(this.api.invoke(requestWorkspaceDeletion, { workspaceId, body })),
    );
  }

  async keep({ id: workspaceId }: Workspace): Promise<void> {
    this.active.update(
      await firstValueFrom(this.api.invoke(cancelWorkspaceDeletion, { workspaceId })),
    );
  }

  /** En el momento: esa persona es la dueña y quien lo pasa ya no está. */
  async transfer(workspace: Workspace, heir: Member, password: string): Promise<void> {
    const body = { password, newOwnerId: heir.userId };
    await firstValueFrom(this.api.invoke(transferWorkspace, { workspaceId: workspace.id, body }));
    await this.forget(workspace, TEXT.nowBelongsTo(workspace.name, heir.name));
  }

  /** Sigue siendo suyo hasta que esa persona acepte. Devuelve el enlace si el correo no salió. */
  async offer(workspace: Workspace, email: string, password: string): Promise<string | null> {
    const invitation = await firstValueFrom(
      this.api.invoke(createInvitation, {
        workspaceId: workspace.id,
        body: { email, role: 'OWNER', password },
      }),
    );
    return invitation.emailSent ? null : (invitation.link ?? null);
  }

  /** Crea un espacio con lo que trae la copia y pasa a trabajar en él. */
  async restore(body: RestoreBackup$Params['body']): Promise<void> {
    // El nombre lo pone el servidor: si se cortó la red, vale cualquiera suyo que antes no estuviera
    const { id, name } = await this.restoring.create(
      () => firstValueFrom(this.api.invoke(restoreBackup, { body })),
      (one) => 'role' in one && one.role === 'OWNER',
    );
    // La copia ya se cargó: aunque falle leer la lista, no se debe ofrecer cargarla otra vez
    await this.refresh();
    const loaded = this.active.all().find((space) => space.id === id);
    if (loaded) {
      this.active.select(loaded);
    }
    this.toaster.show(loaded ? TEXT.isLoadedYoureNowIn(name) : TEXT.isLoaded(name));
    await this.router.navigateByUrl(this.home());
  }

  /** Sin ningún espacio no hay nada que mostrar: toca crear el primero. */
  private home(): string {
    return this.active.all().length > 0 ? '/summary' : '/welcome';
  }

  private async forget(workspace: Workspace, message: string): Promise<void> {
    const current = this.active.id() === workspace.id;
    this.active.show(this.active.all().filter(({ id }) => id !== workspace.id));
    this.toaster.show(message);
    await this.router.navigateByUrl(current ? this.home() : '/settings');
  }

  /** Vuelve a pedir la lista: alguien quitó a la persona de un espacio, o cambió su rol. */
  refresh(): Promise<void> {
    this.refreshing ??= this.reload().finally(() => {
      this.refreshing = null;
    });
    return this.refreshing;
  }

  private async reload(): Promise<void> {
    const person = this.session.user()?.id;
    const before = this.active.workspace();
    let workspaces: Workspace[];
    try {
      workspaces = await firstValueFrom(this.api.invoke(listWorkspaces));
    } catch (error) {
      if (error instanceof ApiError) return; // La pantalla ya muestra el fallo que lo motivó
      throw error;
    }
    if (!person || this.session.user()?.id !== person) {
      return;
    }
    this.active.show(workspaces);
    if (before && !workspaces.some(({ id }) => id === before.id)) {
      this.toaster.show(TEXT.youNoLongerBelongTo(before.name));
      await this.router.navigateByUrl(this.home());
    }
  }
}
