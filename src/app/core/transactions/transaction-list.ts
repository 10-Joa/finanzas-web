import { Component, computed, inject, input } from '@angular/core';
import { Transaction } from '../../shared/api/models';
import { ActiveWorkspace } from '../workspace/active-workspace';
import { Catalog } from './catalog';
import { describe } from './describe';
import { SettleTitle } from './settle-title';
import { Transactions } from './transactions';

/** Movimientos en filas: día, qué fue, en qué cuenta y cuánto. Al tocar uno se edita; si está pendiente, se confirma. */
@Component({
  selector: 'app-transaction-list',
  imports: [SettleTitle],
  template: `
    <ul class="rows">
      @for (row of rows(); track row.transaction.id) {
        <li>
          <div>
            @if (row.transaction.status === 'PLANNED') {
              <app-settle-title [row]="row" />
            } @else if (active.canEdit()) {
              <button
                type="button"
                class="link title"
                [attr.aria-label]="'Editar ' + row.title + ', ' + row.day + ', ' + row.amount"
                (click)="transactions.open({ original: row.transaction })"
              >
                {{ row.title }}
              </button>
            } @else {
              <p>{{ row.title }}</p>
            }
            <p class="hint">{{ row.day }} · {{ row.detail }}</p>
          </div>
          <strong [class]="row.transaction.type">{{ row.amount }}</strong>
        </li>
      }
    </ul>
  `,
  styles: `
    li {
      flex-wrap: nowrap;
    }
    .title {
      color: var(--color-text);
      text-align: start;
    }
    strong {
      flex: none;
      font-variant-numeric: tabular-nums;
    }
    .INCOME {
      color: var(--color-income);
    }
    .EXPENSE {
      color: var(--color-expense);
    }
  `,
})
export class TransactionList {
  protected readonly active = inject(ActiveWorkspace);
  protected readonly transactions = inject(Transactions);
  readonly items = input.required<readonly Transaction[]>();
  readonly catalog =
    input.required<Pick<Catalog, 'accounts' | 'names' | 'categories' | 'projects'>>();

  protected readonly rows = computed(() =>
    this.items().map((item) =>
      describe(item, this.catalog(), this.active.workspace()?.baseCurrency),
    ),
  );
}
