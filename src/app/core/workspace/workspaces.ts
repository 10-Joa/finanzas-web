import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Api } from '../../shared/api/api';
import {
  createWorkspace,
  listWorkspaces,
  removeMember,
  updateSettings,
} from '../../shared/api/functions';
import { Workspace, WorkspaceCreate, WorkspaceSettings } from '../../shared/api/models';
import { Toaster } from '../../shared/ui/toast';
import { Session } from '../auth/session';
import { ApiError } from '../http/api-error';
import { ActiveWorkspace } from './active-workspace';

/** Lo que cambia los espacios de la persona. */
@Injectable({ providedIn: 'root' })
export class Workspaces {
  private readonly api = inject(Api);
  private readonly active = inject(ActiveWorkspace);
  private readonly session = inject(Session);
  private readonly router = inject(Router);
  private readonly toaster = inject(Toaster);
  private refreshing: Promise<void> | null = null;

  /** Cambia de espacio. Va al Resumen: la página abierta puede ser de algo que el otro espacio no tiene. */
  async open(workspace: Workspace): Promise<void> {
    this.active.select(workspace);
    await this.router.navigateByUrl('/summary');
  }

  /** El espacio nuevo empieza por elegir sus categorías. */
  async create(workspace: WorkspaceCreate): Promise<void> {
    this.active.select(await firstValueFrom(this.api.invoke(createWorkspace, { body: workspace })));
    await this.router.navigateByUrl('/welcome/categories');
  }

  /** Solo se envía lo que cambia: el servidor conserva lo demás. */
  async save(workspaceId: string, changes: WorkspaceSettings): Promise<void> {
    this.active.update(
      await firstValueFrom(this.api.invoke(updateSettings, { workspaceId, body: changes })),
    );
  }

  async leave(workspace: Workspace): Promise<void> {
    const userId = this.session.user()?.id ?? '';
    await firstValueFrom(this.api.invoke(removeMember, { workspaceId: workspace.id, userId }));
    this.active.show(this.active.all().filter(({ id }) => id !== workspace.id));
    this.toaster.show(`Saliste de «${workspace.name}».`);
    await this.router.navigateByUrl('/summary');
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
      this.toaster.show(`Ya no perteneces a «${before.name}».`);
      await this.router.navigateByUrl('/summary');
    }
  }
}
