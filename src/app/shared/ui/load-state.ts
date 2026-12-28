import { Component, Resource, computed, input } from '@angular/core';
import { DisplayableError, ErrorMessage } from './error-message';
import { texts } from '../i18n/language';

const TEXT = texts({
  es: {
    loading: 'Cargando…',
    tryAgain: 'Reintentar',
  },
  en: {
    loading: 'Loading…',
    tryAgain: 'Try again',
  },
});

/** Mientras se cargan los datos de un `resource`, o si fallaron. Con datos no muestra nada. */
@Component({
  selector: 'app-load-state',
  imports: [ErrorMessage],
  template: `
    @if (!of().hasValue() && !error()) {
      <p class="hint" role="status">{{ t.loading }}</p>
    }
    <app-error-message [error]="error()">
      <button type="button" class="btn" (click)="of().reload()">{{ t.tryAgain }}</button>
    </app-error-message>
  `,
  styles: `
    button {
      margin-block-start: var(--space-2);
    }
  `,
})
export class LoadState {
  protected readonly t = TEXT;
  readonly of = input.required<Resource<unknown> & { reload: () => boolean }>();
  protected readonly error = computed<DisplayableError | null>(() => this.of().error() ?? null);
}
