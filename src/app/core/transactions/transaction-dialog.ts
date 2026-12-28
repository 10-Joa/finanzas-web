import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, inject, signal } from '@angular/core';
import { DialogFrame } from '../../shared/ui/dialog-frame';
import { TransactionEditor } from './transaction-editor';
import { TransactionStart } from './transactions';
import { texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    editCardPurchase: 'Editar compra con tarjeta',
    editCardPayment: 'Editar pago de tarjeta',
    editTransaction: 'Editar movimiento',
    newTransaction: 'Nuevo movimiento',
  },
  en: {
    editCardPurchase: 'Edit card purchase',
    editCardPayment: 'Edit card payment',
    editTransaction: 'Edit transaction',
    newTransaction: 'New transaction',
  },
});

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
      ? { purchase: TEXT.editCardPurchase, payment: TEXT.editCardPayment }[this.start.card]
      : this.start.original
        ? TEXT.editTransaction
        : TEXT.newTransaction);
}
