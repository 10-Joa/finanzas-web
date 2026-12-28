import { Component, inject, input, signal } from '@angular/core';
import { ApiError } from '../../core/http/api-error';
import { ActiveWorkspace } from '../../core/workspace/active-workspace';
import { MODULES } from '../../core/workspace/module-choice';
import { Workspaces } from '../../core/workspace/workspaces';
import { ModuleName, Workspace } from '../../shared/api/models';
import { MODULE_LABELS } from '../../shared/format/labels';
import { ErrorMessage } from '../../shared/ui/error-message';
import { texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    spaceModules: 'Módulos del espacio',
    turnOnOnlyWhatThis:
      'Activa solo lo que usa este espacio. Al apagar uno se oculta del menú, pero sus datos se conservan.',
    summaryWeekAndAccountsAlways: 'Resumen, Semana y Cuentas (siempre)',
  },
  en: {
    spaceModules: 'Features',
    turnOnOnlyWhatThis:
      'Turn on only what you use in this space. Turning something off hides it from the menu, but its data is kept.',
    summaryWeekAndAccountsAlways: 'Summary, Week and Accounts (always)',
  },
});

/** Se guardan al tocarlos: el menú cambia a la vez y se deshace igual de fácil. */
@Component({
  selector: 'app-modules-card',
  imports: [ErrorMessage],
  host: { role: 'region', 'aria-labelledby': 'modules' },
  template: `
    <h2 id="modules">{{ t.spaceModules }}</h2>
    <p class="hint">
      {{ t.turnOnOnlyWhatThis }}
    </p>
    <div class="options">
      <label><input type="checkbox" checked disabled /> {{ t.summaryWeekAndAccountsAlways }}</label>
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
  protected readonly t = TEXT;
  private readonly workspaces = inject(Workspaces);
  protected readonly active = inject(ActiveWorkspace);
  readonly workspace = input.required<Workspace>();
  protected readonly modules = MODULES;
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
