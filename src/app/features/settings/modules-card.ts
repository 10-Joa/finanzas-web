import { Component, inject, input, signal } from '@angular/core';
import { ApiError } from '../../core/http/api-error';
import { ActiveWorkspace } from '../../core/workspace/active-workspace';
import { Workspaces } from '../../core/workspace/workspaces';
import { ModuleName, Workspace } from '../../shared/api/models';
import { MODULE_LABELS } from '../../shared/format/labels';
import { ErrorMessage } from '../../shared/ui/error-message';

/** Se guardan al tocarlos: el menú cambia a la vez y se deshace igual de fácil. */
@Component({
  selector: 'app-modules-card',
  imports: [ErrorMessage],
  host: { role: 'region', 'aria-labelledby': 'modules' },
  template: `
    <h2 id="modules">Módulos del espacio</h2>
    <p class="hint">
      Activa solo lo que usa este espacio. Al apagar uno se oculta del menú, pero sus datos se
      conservan.
    </p>
    <div class="options">
      <label><input type="checkbox" checked disabled /> Resumen, Semana y Cuentas (siempre)</label>
      @for (module of modules; track module) {
        <label>
          <input
            type="checkbox"
            [checked]="shown().includes(module)"
            [disabled]="!active.isOwner()"
            (change)="toggle(module, $event)"
          />
          {{ labels[module] }}
        </label>
      }
    </div>
    <app-error-message [error]="error()" />
  `,
  styles: `
    h2 {
      margin-block-end: var(--space-2);
    }
    .options {
      display: flex;
      flex-wrap: wrap;
      gap: 0 var(--space-6);
      margin-block-start: var(--space-2);
    }
    label {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      min-block-size: var(--touch);
    }
    input {
      flex: none;
      inline-size: 1.25rem;
      block-size: 1.25rem;
      margin: 0;
      accent-color: var(--color-primary);
    }
  `,
})
export class ModulesCard {
  private readonly workspaces = inject(Workspaces);
  protected readonly active = inject(ActiveWorkspace);
  readonly workspace = input.required<Workspace>();
  protected readonly modules: readonly ModuleName[] = [
    'INSTALLMENTS',
    'SAVINGS',
    'PROJECTS',
    'REPORTS',
  ];
  protected readonly labels = MODULE_LABELS;
  protected readonly error = signal<ApiError | null>(null);

  /** Lo que se ha marcado y aún se está guardando. `null`: lo que dice el servidor. */
  private readonly wanted = signal<readonly ModuleName[] | null>(null);
  protected readonly shown = () => this.wanted() ?? this.workspace().enabledModules;
  private queue = Promise.resolve();

  protected toggle(module: ModuleName, event: Event): void {
    const on = (event.target as HTMLInputElement).checked;
    const wanted = this.modules.filter((name) =>
      name === module ? on : this.shown().includes(name),
    );
    this.wanted.set(wanted);
    this.error.set(null);
    // De uno en uno: dos cambios seguidos podrían llegar al servidor en otro orden
    this.queue = this.queue.then(() => this.save(wanted));
  }

  private async save(wanted: readonly ModuleName[]): Promise<void> {
    if (this.wanted() !== wanted) {
      return; // Ya hay un cambio más nuevo, que incluye este
    }
    try {
      await this.workspaces.save(this.workspace().id, { enabledModules: [...wanted] });
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      this.error.set(error);
    }
    if (this.wanted() === wanted) {
      this.wanted.set(null);
    }
  }
}
