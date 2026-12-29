import { Component, inject } from '@angular/core';
import { texts } from '../../shared/i18n/language';
import { AppUpdates } from './app-updates';

const TEXT = texts({
  es: {
    newVersionReady: 'Hay una versión nueva de la app. Al actualizar se recarga la página.',
    update: 'Actualizar',
  },
  en: {
    newVersionReady: 'A new version of the app is ready. Updating reloads the page.',
    update: 'Update',
  },
});

/** Franja sobre las páginas cuando ya se descargó otra versión. */
@Component({
  selector: 'app-update-notice',
  // `aria-live`: aparece sin que la persona haya hecho nada
  host: { role: 'status', 'aria-live': 'polite' },
  template: `
    @if (updates.ready()) {
      <div class="notice">
        <p>{{ t.newVersionReady }}</p>
        <button type="button" class="btn" (click)="updates.apply()">{{ t.update }}</button>
      </div>
    }
  `,
  styles: `
    div {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-2) var(--space-4);
      margin-block-end: var(--space-4);
    }
    p {
      flex: 1 1 14rem;
    }
  `,
})
export class UpdateNotice {
  protected readonly t = TEXT;
  protected readonly updates = inject(AppUpdates);
}
