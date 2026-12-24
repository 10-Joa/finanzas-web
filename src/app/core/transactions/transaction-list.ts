import { Component, computed, inject, input } from '@angular/core';
import { Transaction } from '../../shared/api/models';
import { formatDate } from '../../shared/format/dates';
import { TX_TYPE_LABELS } from '../../shared/format/labels';
import { formatMoney } from '../../shared/format/money';
import { ActiveWorkspace } from '../workspace/active-workspace';
import { Catalog } from './catalog';
import { Transactions } from './transactions';

/** Movimientos en filas: día, qué fue, en qué cuenta y cuánto. Al tocar uno se edita. */
@Component({
  selector: 'app-transaction-list',
  template: `
    <ul class="rows">
      @for (row of rows(); track row.transaction.id) {
        <li>
          <div>
            @if (active.canEdit()) {
              <button
                type="button"
                class="link"
                [attr.aria-label]="'Editar ' + row.title + ', ' + row.day + ', ' + row.amount"
                (click)="transactions.open({ original: row.transaction })"
              >
                {{ row.title }}
              </button>
            } @else {
              <p>{{ row.title }}</p>
            }
            <p class="hint">{{ row.detail }}</p>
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
    .link {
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
  readonly catalog = input.required<Pick<Catalog, 'names' | 'categories'>>();

  protected readonly rows = computed(() => {
    const { names, categories } = this.catalog();
    const base = this.active.workspace()?.baseCurrency;
    const account = (id?: string) => (id && names.get(id)) ?? '—';
    return this.items().map((transaction) => {
      const { type, note, categoryId, accountId, toAccountId, amount, currency } = transaction;
      const category = categories.find(({ id }) => id === categoryId)?.name;
      const title = note ?? category ?? TX_TYPE_LABELS[type];
      const day = formatDate(transaction.date, 'day');
      const where =
        type === 'TRANSFER'
          ? `${account(accountId)} → ${account(toAccountId)}`
          : account(accountId);
      return {
        transaction,
        title,
        day,
        detail: [day, where, note && category].filter(Boolean).join(' · '),
        // Entre cuentas propias no se gana ni se pierde: va sin signo
        amount: formatMoney(type === 'EXPENSE' ? -amount : amount, currency, {
          signed: type !== 'TRANSFER',
          symbol: currency !== base,
        }),
      };
    });
  });
}
