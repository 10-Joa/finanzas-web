import { Component, input, model } from '@angular/core';
import { ModuleName } from '../../shared/api/models';
import { MODULE_LABELS } from '../../shared/format/labels';
import { texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    purchasesInInstallmentsAndLoans: 'Compras a plazos y préstamos.',
    saveUpForSomethingAnd: 'Juntar para algo, con su avance.',
    whatARenovationATrip: 'Lo que cuesta una obra, un viaje o un evento.',
    monthlyChartsAndLimitsBy: 'Gráficos por mes y límites por categoría.',
    whatDoYouWantTo: '¿Qué quieres usar?',
    summaryWeekAndAccountsAre:
      'Resumen, Semana y Cuentas están siempre. Desmarca lo que no necesites; lo cambias cuando quieras en Ajustes.',
  },
  en: {
    purchasesInInstallmentsAndLoans: 'Installment purchases and loans.',
    saveUpForSomethingAnd: 'Save up for something and track your progress.',
    whatARenovationATrip: 'Track the cost of a renovation, a trip or an event.',
    monthlyChartsAndLimitsBy: 'Monthly charts and spending limits by category.',
    whatDoYouWantTo: 'What do you want to use?',
    summaryWeekAndAccountsAre:
      'Summary, Week and Accounts are always on. Uncheck anything you don’t need; you can change this anytime in Settings.',
  },
});

/** Las secciones que se pueden apagar, en el orden del menú. */
export const MODULES: readonly ModuleName[] = ['INSTALLMENTS', 'SAVINGS', 'PROJECTS', 'REPORTS'];

const PURPOSE: Record<ModuleName, string> = {
  INSTALLMENTS: TEXT.purchasesInInstallmentsAndLoans,
  SAVINGS: TEXT.saveUpForSomethingAnd,
  PROJECTS: TEXT.whatARenovationATrip,
  REPORTS: TEXT.monthlyChartsAndLimitsBy,
};

/** Qué secciones usa un espacio nuevo. */
@Component({
  selector: 'app-module-choice',
  template: `
    <fieldset [disabled]="disabled()">
      <legend>{{ t.whatDoYouWantTo }}</legend>
      <p class="hint">
        {{ t.summaryWeekAndAccountsAre }}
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
  protected readonly t = TEXT;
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
