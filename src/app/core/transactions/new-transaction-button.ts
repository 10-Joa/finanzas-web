import { Component, inject } from '@angular/core';
import { ActiveWorkspace } from '../workspace/active-workspace';
import { Transactions } from './transactions';
import { texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    newTransaction: '+ Nuevo movimiento',
  },
  en: {
    newTransaction: '+ New transaction',
  },
});

/** «+ Nuevo movimiento», en un diálogo. En el celular no sale: ahí está el «+» de la barra inferior. */
@Component({
  selector: 'app-new-transaction-button',
  template: `
    @if (active.canEdit()) {
      <button type="button" class="btn btn-primary from-tablet" (click)="transactions.open()">
        {{ t.newTransaction }}
      </button>
    }
  `,
})
export class NewTransactionButton {
  protected readonly t = TEXT;
  protected readonly active = inject(ActiveWorkspace);
  protected readonly transactions = inject(Transactions);
}
