import { Component, computed, input } from '@angular/core';
import { Icon } from './icon';
import { texts } from '../i18n/language';

const TEXT = texts({
  es: {
    supportCode: 'Código de soporte:',
  },
  en: {
    supportCode: 'Support code:',
  },
});

/** Lo mínimo que hace falta para mostrar un fallo; `ApiError` lo cumple. */
export interface DisplayableError {
  readonly message: string;
  readonly supportCode?: string | null;
}

/** Los demás son errores de programación: su texto no es para la persona y deben llegar al registro. */
export function isDisplayable(error: unknown): error is DisplayableError {
  return error instanceof Error && 'supportCode' in error;
}

/** Fallo de una acción o de una carga. Los errores de un campo van junto a su campo, no aquí. */
@Component({
  selector: 'app-error-message',
  imports: [Icon],
  // La región existe siempre: así el lector de pantalla anuncia el texto cuando aparece
  host: { role: 'alert' },
  template: `
    @if (error(); as failure) {
      <div class="box">
        <app-icon name="alert" />
        <div>
          <p>{{ failure.message }}</p>
          @if (supportCode(); as code) {
            <p class="support">
              {{ t.supportCode }} <code>{{ code }}</code>
            </p>
          }
          <ng-content />
        </div>
      </div>
    }
  `,
  styles: `
    .box {
      display: flex;
      gap: var(--space-2);
      padding: var(--space-3);
      border: 1px solid var(--color-danger);
      border-radius: var(--radius-control);
      background: var(--color-surface);
    }
    app-icon {
      color: var(--color-danger);
    }
    .support {
      color: var(--color-text-muted);
      font-size: var(--text-sm);
      overflow-wrap: anywhere;
    }
    code {
      user-select: all;
    }
  `,
})
export class ErrorMessage {
  protected readonly t = TEXT;
  readonly error = input.required<DisplayableError | null>();
  protected readonly supportCode = computed(() => this.error()?.supportCode ?? null);
}
