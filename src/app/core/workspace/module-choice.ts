import { Component, input, model } from '@angular/core';
import { ModuleName } from '../../shared/api/models';
import { MODULE_LABELS } from '../../shared/format/labels';

/** Las secciones que se pueden apagar, en el orden del menú. */
export const MODULES: readonly ModuleName[] = ['INSTALLMENTS', 'SAVINGS', 'PROJECTS', 'REPORTS'];

const PURPOSE: Record<ModuleName, string> = {
  INSTALLMENTS: 'Compras a plazos y préstamos.',
  SAVINGS: 'Juntar para algo, con su avance.',
  PROJECTS: 'Lo que cuesta una obra, un viaje o un evento.',
  REPORTS: 'Gráficos por mes y límites por categoría.',
};

/** Qué secciones usa un espacio nuevo. */
@Component({
  selector: 'app-module-choice',
  template: `
    <fieldset [disabled]="disabled()">
      <legend>¿Qué quieres usar?</legend>
      <p class="hint">
        Resumen, Semana y Cuentas están siempre. Desmarca lo que no necesites; lo cambias cuando
        quieras en Ajustes.
      </p>
      @for (module of modules; track module) {
        <label>
          <input
            type="checkbox"
            [checked]="selected().includes(module)"
            (change)="toggle(module, $event)"
          />
          <span>
            {{ labels[module] }}
            <span class="hint">{{ purpose[module] }}</span>
          </span>
        </label>
      }
    </fieldset>
  `,
  styles: `
    fieldset {
      min-inline-size: 0;
      margin: 0;
      padding: 0;
      border: 0;
    }
    legend {
      padding: 0;
      font-weight: 600;
    }
    label {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      min-block-size: var(--touch);
      padding-block: var(--space-1);
    }
    label > span,
    label .hint {
      display: block;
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
export class ModuleChoice {
  readonly selected = model.required<readonly ModuleName[]>();
  readonly disabled = input(false);
  protected readonly modules = MODULES;
  protected readonly labels = MODULE_LABELS;
  protected readonly purpose = PURPOSE;

  protected toggle(module: ModuleName, event: Event): void {
    const on = (event.target as HTMLInputElement).checked;
    this.selected.update((before) =>
      MODULES.filter((name) => (name === module ? on : before.includes(name))),
    );
  }
}
