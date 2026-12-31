import { Component, DOCUMENT, ElementRef, Injectable, inject, signal } from '@angular/core';

const DURATION = 5000;
/** Con un botón hay que dar tiempo a leerlo y a llegar a él. */
const ACTION_DURATION = 10_000;

export interface ToastAction {
  label: string;
  run: () => void;
  /** No se va solo: sin hacerlo no se puede seguir. */
  stays?: boolean;
}

/** Aviso breve de que algo salió bien. Los fallos no van aquí: se quedan junto a lo que falló. */
@Injectable({ providedIn: 'root' })
export class Toaster {
  private readonly current = signal('');
  private timer: ReturnType<typeof setTimeout> | undefined;
  private readonly offered = signal<ToastAction | null>(null);
  readonly message = this.current.asReadonly();
  readonly action = this.offered.asReadonly();

  /** `action`: lo que se puede hacer mientras se ve el aviso, como «Deshacer». */
  show(message: string, action: ToastAction | null = null): void {
    clearTimeout(this.timer);
    this.current.set(message);
    this.offered.set(action);
    this.resume();
  }

  /** Mientras se tiene encima el puntero o el foco. */
  pause(): void {
    clearTimeout(this.timer);
  }

  resume(): void {
    clearTimeout(this.timer);
    const action = this.offered();
    if (this.current() && !action?.stays) {
      this.timer = setTimeout(() => this.hide(), action ? ACTION_DURATION : DURATION);
    }
  }

  /** Se quita antes de actuar: así no se puede pulsar dos veces. */
  act(): void {
    const action = this.offered();
    this.hide();
    action?.run();
  }

  private hide(): void {
    clearTimeout(this.timer);
    this.current.set('');
    this.offered.set(null);
  }
}

/** Va una sola vez, en la raíz: el aviso sigue visible al cambiar de página. */
@Component({
  selector: 'app-toast',
  // `aria-live` no es de más: por él, los diálogos no lo ocultan al lector de pantalla
  host: { role: 'status', 'aria-live': 'polite' },
  template: `
    @if (toaster.message(); as message) {
      <div
        (pointerenter)="toaster.pause()"
        (pointerleave)="toaster.resume()"
        (focusin)="toaster.pause()"
        (focusout)="toaster.resume()"
      >
        <p>{{ message }}</p>
        @if (toaster.action(); as action) {
          <button type="button" (click)="toaster.act()">{{ action.label }}</button>
        }
      </div>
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
    div {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      padding: var(--space-3) var(--space-4);
      pointer-events: auto;
      border-radius: var(--radius-control);
      background: var(--color-text);
      color: var(--color-surface);
    }
    div:has(button) {
      padding-block: 0;
    }
    /* Sin nada que tocar no estorba a lo que tiene debajo */
    div:not(:has(button)) {
      pointer-events: none;
    }
    button {
      min-block-size: var(--touch);
      padding-inline: var(--space-2);
      border: 0;
      background: none;
      color: inherit;
      font: inherit;
      font-weight: 700;
      text-decoration: underline;
      cursor: pointer;
      pointer-events: auto;
    }
    button:focus-visible {
      outline-color: currentColor;
      outline-offset: -4px;
    }
  `,
})
export class Toast {
  protected readonly toaster = inject(Toaster);

  constructor() {
    // Al abrir un diálogo se oculta el resto de la app: tiene que estar fuera de ella
    inject(DOCUMENT).body.append(inject<ElementRef<HTMLElement>>(ElementRef).nativeElement);
  }
}
