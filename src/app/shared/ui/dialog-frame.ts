import { ComponentType } from '@angular/cdk/portal';
import { Dialog, DialogRef } from '@angular/cdk/dialog';
import { Component, effect, inject, input } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationStart, Router } from '@angular/router';
import { filter } from 'rxjs';
import { Icon } from './icon';
import { texts } from '../i18n/language';

const TEXT = texts({
  es: {
    close: 'Cerrar',
  },
  en: {
    close: 'Close',
  },
});

const TITLE_ID = 'dialog-title';

/** Para abrir un formulario en un diálogo: `dialog.open(MiDialogo, FORM_DIALOG)`. */
export const FORM_DIALOG = { ariaLabelledBy: TITLE_ID, autoFocus: 'input' };

/** Para un diálogo que no empieza por un campo. */
export const PLAIN_DIALOG = { ariaLabelledBy: TITLE_ID, autoFocus: 'first-tabbable' };

/** Para un diálogo que primero pide datos: su contenido pone el foco cuando llega. */
export const LOADING_DIALOG = { ariaLabelledBy: TITLE_ID, autoFocus: 'dialog' };

/** Marco de los diálogos: título, cerrar y contenido. `Dialog` del CDK atrapa el foco y lo devuelve al cerrar. */
@Component({
  selector: 'app-dialog-frame',
  imports: [Icon],
  template: `
    <header>
      <h2 [id]="titleId">{{ heading() }}</h2>
      <button type="button" class="btn" [attr.aria-label]="t.close" (click)="close()">
        <app-icon name="close" />
      </button>
    </header>
    <ng-content />
  `,
  styles: `
    :host {
      display: block;
      inline-size: min(28rem, 100vw - 2 * var(--space-4));
      max-block-size: calc(100dvh - 2 * var(--space-4));
      padding: var(--space-6);
      overflow-y: auto;
      border-radius: var(--radius-card);
      background: var(--color-surface);
    }
    header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-3);
      margin-block-end: var(--space-4);
    }
    h2 {
      min-inline-size: 0;
      font-size: var(--text-h1);
      overflow-wrap: anywhere;
    }
    header button {
      inline-size: var(--touch);
      padding: 0;
    }
  `,
})
export class DialogFrame {
  protected readonly t = TEXT;
  readonly heading = input.required<string>();
  /** Mientras se guarda no se puede cerrar: no se sabría si se guardó. */
  readonly busy = input(false);
  private readonly dialog = inject<DialogRef>(DialogRef);
  protected readonly titleId = TITLE_ID;

  constructor() {
    effect(() => {
      this.dialog.disableClose = this.busy();
    });
    // Si la sesión termina con el diálogo abierto, no debe quedar encima de la página de entrar
    inject(Router)
      .events.pipe(
        filter((event) => event instanceof NavigationStart),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.dialog.close());
  }

  protected close(): void {
    if (!this.busy()) {
      this.dialog.close();
    }
  }
}

/**
 * Abre un formulario que ya tiene sus datos. Se enlaza en el acto: un campo de fecha avisa de su validez al pintarse, y si aún
 * no tiene su valor Angular deja un error en la consola (NG0950).
 */
export function openForm<R>(
  dialog: Dialog,
  component: ComponentType<unknown>,
  data: unknown,
): DialogRef<R> {
  const ref = dialog.open<R>(component, { ...FORM_DIALOG, data });
  ref.componentRef?.changeDetectorRef.detectChanges();
  return ref;
}
