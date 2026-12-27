import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, inject, signal } from '@angular/core';
import { DialogFrame } from '../../shared/ui/dialog-frame';
import { TransactionEditor } from './transaction-editor';
import { TransactionStart } from './transactions';

/** Registrar o editar un movimiento sin salir de la página. */
@Component({
  selector: 'app-transaction-dialog',
  imports: [DialogFrame, TransactionEditor],
  template: `
    <app-dialog-frame [heading]="heading" [busy]="busy()">
      <app-transaction-editor
        [start]="start"
        (working)="busy.set($event)"
        (done)="dialog.close()"
      />
    </app-dialog-frame>
  `,
})
export class TransactionDialog {
  protected readonly dialog = inject<DialogRef>(DialogRef);
  protected readonly start = inject<TransactionStart>(DIALOG_DATA);
  protected readonly busy = signal(false);
  protected readonly heading =
    this.start.heading ??
    (this.start.card
      ? { purchase: 'Editar compra con tarjeta', payment: 'Editar pago de tarjeta' }[
          this.start.card
        ]
      : this.start.original
        ? 'Editar movimiento'
        : 'Nuevo movimiento');
}
