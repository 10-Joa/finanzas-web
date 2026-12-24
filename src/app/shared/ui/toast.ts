import { Component, Injectable, inject, signal } from '@angular/core';

const DURATION = 5000;

/** Aviso breve de que algo salió bien. Los fallos no van aquí: se quedan junto a lo que falló. */
@Injectable({ providedIn: 'root' })
export class Toaster {
  private readonly current = signal('');
  private timer: ReturnType<typeof setTimeout> | undefined;
  readonly message = this.current.asReadonly();

  show(message: string): void {
    clearTimeout(this.timer);
    this.current.set(message);
    this.timer = setTimeout(() => this.current.set(''), DURATION);
  }
}

/** Va una sola vez, en la raíz: el aviso sigue visible al cambiar de página. */
@Component({
  selector: 'app-toast',
  host: { role: 'status' },
  template: `
    @if (toaster.message(); as message) {
      <p>{{ message }}</p>
    }
  `,
  styles: `
    :host {
      position: fixed;
      inset: auto 0 calc(var(--bottom-nav) + var(--space-4) + env(safe-area-inset-bottom));
      z-index: 1100;
      display: grid;
      justify-content: center;
      padding-inline: var(--space-4);
      pointer-events: none;
    }
    p {
      padding: var(--space-3) var(--space-4);
      border-radius: var(--radius-control);
      background: var(--color-text);
      color: var(--color-surface);
    }
  `,
})
export class Toast {
  protected readonly toaster = inject(Toaster);
}
