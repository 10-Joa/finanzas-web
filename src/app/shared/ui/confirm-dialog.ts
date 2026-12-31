import { DIALOG_DATA, Dialog, DialogRef } from '@angular/cdk/dialog';
import { Component, inject, signal } from '@angular/core';
import { PLAIN_DIALOG, DialogFrame } from './dialog-frame';
import { DisplayableError, ErrorMessage, isDisplayable } from './error-message';
import { texts } from '../i18n/language';

const TEXT = texts({
  es: {
    cancel: 'Cancelar',
    oneMoment: 'Un momento…',
  },
  en: {
    cancel: 'Cancel',
    oneMoment: 'One moment…',
  },
});

export interface Confirmation {
  heading: string;
  message: string;
  /** El botón dice lo que hace («Quitar»), nunca «Aceptar». */
  action: string;
  /** Con qué se cierra sin hacerlo. Si no, «Cancelar». */
  cancel?: string;
  /** No borra ni quita nada: el botón no va en rojo. */
  harmless?: boolean;
  /** Si falla, el diálogo sigue abierto y muestra el motivo. */
  run: () => Promise<unknown>;
}

/** Pregunta antes de algo que no se puede deshacer. Devuelve el diálogo, por si hay que seguir al cerrarse. */
export function askToConfirm(
  dialog: Dialog,
  confirmation: Confirmation,
): DialogRef<unknown, ConfirmDialog> {
  return dialog.open(ConfirmDialog, {
    autoFocus: PLAIN_DIALOG.autoFocus,
    // Puede ir encima de otro diálogo, y los dos títulos tienen el mismo id: se leería el de abajo
    ariaLabel: confirmation.heading,
    data: confirmation,
  });
}

@Component({
  selector: 'app-confirm-dialog',
  imports: [DialogFrame, ErrorMessage],
  template: `
    <app-dialog-frame [heading]="data.heading" [busy]="busy()">
      <div class="form">
        <p>{{ data.message }}</p>
        <app-error-message [error]="error()" />
        <div class="actions">
          <button
            type="button"
            class="btn"
            [attr.aria-disabled]="busy() || null"
            (click)="cancel()"
          >
            {{ data.cancel ?? t.cancel }}
          </button>
          <button
            type="button"
            class="btn"
            [class.btn-danger]="!data.harmless"
            [class.btn-primary]="data.harmless"
            [attr.aria-disabled]="busy() || null"
            (click)="confirm()"
          >
            {{ busy() ? t.oneMoment : data.action }}
          </button>
        </div>
      </div>
    </app-dialog-frame>
  `,
})
export class ConfirmDialog {
  protected readonly t = TEXT;
  protected readonly data = inject<Confirmation>(DIALOG_DATA);
  private readonly dialog = inject<DialogRef>(DialogRef);
  protected readonly busy = signal(false);
  protected readonly error = signal<DisplayableError | null>(null);

  protected cancel(): void {
    if (!this.busy()) {
      this.dialog.close();
    }
  }

  protected async confirm(): Promise<void> {
    if (this.busy()) {
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.data.run();
      this.dialog.close();
    } catch (error) {
      if (!isDisplayable(error)) throw error;
      this.error.set(error);
    } finally {
      this.busy.set(false);
    }
  }
}
