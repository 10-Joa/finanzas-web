import { Injectable, computed, signal } from '@angular/core';
import { ModuleName, Workspace } from '../../shared/api/models';
import { readStored, writeStored } from '../storage/browser-storage';

const KEY = 'finanzas.workspace';

/** Su dueño lo eliminó a propósito, sin eliminar su cuenta. */
export const isBeingDeleted = (workspace: Workspace) => workspace.deletionReason === 'SPACE';

/**
 * Los espacios de la persona y con cuál se trabaja, que da la moneda, la zona horaria, los módulos y el rol. Cada pestaña
 * conserva el suyo al recargar; una pestaña nueva abre el último que se usó.
 */
@Injectable({ providedIn: 'root' })
export class ActiveWorkspace {
  private readonly list = signal<readonly Workspace[]>([]);
  private readonly currentId = signal<string | null>(null);
  private readonly complete = signal(false);

  readonly all = this.list.asReadonly();
  /** `false` hasta tener la lista entera: tras aceptar una invitación solo se conoce ese espacio. */
  readonly loaded = this.complete.asReadonly();
  readonly workspace = computed(
    () => this.list().find((workspace) => workspace.id === this.currentId()) ?? null,
  );
  readonly id = computed(() => this.workspace()?.id ?? null);
  /** Solo oculta acciones: quien decide es el backend. */
  readonly canEdit = computed(() => this.workspace()?.role !== 'VIEWER');
  readonly isOwner = computed(() => this.workspace()?.role === 'OWNER');

  /** La lista que acaba de enviar el servidor. Sigue en el mismo espacio, si todavía está. */
  show(workspaces: readonly Workspace[]): void {
    const wanted = [this.currentId(), readStored('session', KEY), readStored('local', KEY)];
    const id = wanted.find((known) => workspaces.some((workspace) => workspace.id === known));
    this.list.set(workspaces);
    this.complete.set(true);
    this.currentId.set(id ?? workspaces.at(0)?.id ?? null);
  }

  /** Trabajar con este espacio y recordarlo. `null`: la sesión terminó. */
  select(workspace: Workspace | null): void {
    if (workspace === null) {
      this.list.set([]);
      this.complete.set(false);
      this.currentId.set(null);
      return;
    }
    this.update(workspace);
    this.currentId.set(workspace.id);
    writeStored('session', KEY, workspace.id);
    writeStored('local', KEY, workspace.id);
  }

  /** Reemplaza sus datos, o lo añade si es nuevo. */
  update(workspace: Workspace): void {
    this.list.update((all) =>
      all.some(({ id }) => id === workspace.id)
        ? all.map((known) => (known.id === workspace.id ? workspace : known))
        : [...all, workspace],
    );
  }

  /** Si es suyo y le queda otro, propio o compartido: el servidor no deja borrar el único. */
  canDelete(workspace: Workspace): boolean {
    return (
      workspace.role === 'OWNER' &&
      this.list().some((other) => other.id !== workspace.id && !other.deletionAt)
    );
  }

  /** Sin espacio (mientras carga) no se oculta nada. */
  hasModule(module: ModuleName): boolean {
    const workspace = this.workspace();
    return !workspace || workspace.enabledModules.includes(module);
  }
}
