import { Component, DOCUMENT, ElementRef, inject } from '@angular/core';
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
      <p>{{ t.wakingUp }}</p>
    }
  `,
  styles: `
    :host {
      position: fixed;
      inset: env(safe-area-inset-top) 0 auto;
      z-index: 1100;
      display: grid;
      justify-content: center;
      padding: var(--space-2) var(--space-4);
      pointer-events: none;
    }
    p {
      max-inline-size: 40rem;
      padding: var(--space-3) var(--space-4);
      border-radius: var(--radius-control);
      background: var(--color-text);
      color: var(--color-surface);
    }
  `,
})
export class WakeNotice {
  protected readonly t = TEXT;
  protected readonly server = inject(ServerWake);

  constructor() {
    // Como los avisos: al abrir un diálogo se oculta el resto de la app, y la página puede estar desplazada
    inject(DOCUMENT).body.append(inject<ElementRef<HTMLElement>>(ElementRef).nativeElement);
    // Se despierta al abrir la app: mientras la persona escribe su contraseña ya se gana tiempo
    this.server.ready().subscribe({ error: () => undefined });
  }
}
