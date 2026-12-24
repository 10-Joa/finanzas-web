import { Injectable, computed, signal } from '@angular/core';
import { ModuleName, Workspace } from '../../shared/api/models';

/** Espacio con el que se trabaja: da la moneda, la zona horaria, los módulos y el rol. */
@Injectable({ providedIn: 'root' })
export class ActiveWorkspace {
  private readonly current = signal<Workspace | null>(null);

  readonly workspace = this.current.asReadonly();
  readonly id = computed(() => this.current()?.id ?? null);
  /** Solo oculta acciones: quien decide es el backend. */
  readonly canEdit = computed(() => this.current()?.role !== 'VIEWER');
  readonly isOwner = computed(() => this.current()?.role === 'OWNER');

  select(workspace: Workspace | null): void {
    this.current.set(workspace);
  }

  /** Sin espacio todavía (F0, o mientras carga) no se oculta nada. */
  hasModule(module: ModuleName): boolean {
    const workspace = this.current();
    return !workspace || (workspace.enabledModules ?? []).includes(module);
  }
}
