import { Component, inject } from '@angular/core';
import { ActiveWorkspace } from '../workspace/active-workspace';
import { Transactions } from './transactions';

/** «+ Nuevo movimiento», en un diálogo. En el celular no sale: ahí está el «+» de la barra inferior. */
@Component({
  selector: 'app-new-transaction-button',
  template: `
    @if (active.canEdit()) {
      <button type="button" class="btn btn-primary from-tablet" (click)="transactions.open()">
        + Nuevo movimiento
      </button>
    }
  `,
})
export class NewTransactionButton {
  protected readonly active = inject(ActiveWorkspace);
  protected readonly transactions = inject(Transactions);
}
