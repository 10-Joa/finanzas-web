import { Component, inject } from '@angular/core';
import { texts } from '../../shared/i18n/language';
import { ServerWake } from '../http/server-wake';

const TEXT = texts({
  es: {
    wakingUp:
      'El servidor estaba en reposo y se está despertando. Puede tardar unos 2 minutos: no cierres la app.',
  },
  en: {
    wakingUp:
      'The server was asleep and is waking up. This can take about 2 minutes. Keep the app open.',
  },
});

/** Franja sobre toda la app, también en las páginas de entrar, mientras se espera al servidor. */
@Component({
  selector: 'app-wake-notice',
  host: { role: 'status', 'aria-live': 'polite' },
  template: `
    @if (server.slow()) {
      <p class="notice">{{ t.wakingUp }}</p>
    }
  `,
  styles: `
    p {
      margin: var(--space-4);
    }
  `,
})
export class WakeNotice {
  protected readonly t = TEXT;
  protected readonly server = inject(ServerWake);

  constructor() {
    // Se despierta al abrir la app: mientras la persona escribe su contraseña ya se gana tiempo
    this.server.ready().subscribe({ error: () => undefined });
  }
}
