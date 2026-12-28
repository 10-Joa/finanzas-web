import { Component, computed, inject, input } from '@angular/core';
import { Transaction } from '../../shared/api/models';
import { formatMoney } from '../../shared/format/money';
import { ActiveWorkspace } from '../workspace/active-workspace';
import { Catalog } from './catalog';
import { Described, describe } from './describe';
import { SettleTitle } from './settle-title';
import { Transactions } from './transactions';
import { texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    edit: 'Editar ',
    transfer: 'Transferencia',
    byCard: 'Con tarjeta',
    cardPayment: 'Pago de tarjeta',
  },
  en: {
    edit: 'Edit ',
    transfer: 'Transfer',
    byCard: 'Card',
    cardPayment: 'Card payment',
  },
});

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
                [attr.aria-label]="t.edit + row.title + ', ' + row.day + ', ' + row.amount"
                (click)="transactions.open({ original: row.transaction, card: row.card })"
              >
                {{ row.title }}
              </button>
            } @else {
              <p>{{ row.title }}</p>
            }
            <p class="hint">
              {{ row.day }} · {{ row.detail }}
              @if (row.tag) {
                <span class="tag">{{ row.tag }}</span>
              }
            </p>
          </div>
          <strong [class]="row.tone">{{ row.amount }}</strong>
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
  protected readonly t = TEXT;
  protected readonly active = inject(ActiveWorkspace);
  protected readonly transactions = inject(Transactions);
  readonly items = input.required<readonly Transaction[]>();
  readonly catalog =
    input.required<Pick<Catalog, 'accounts' | 'names' | 'categories' | 'projects'>>();

  /** La cuenta que se está viendo: una transferencia sale con lo que entró o salió de ella. */
  readonly of = input<string>();

  protected readonly rows = computed(() =>
    this.items().map((item) => {
      const space = this.active.workspace();
      const row = describe(item, this.catalog(), space?.baseCurrency, space?.cardAccountingMode);
      // Con nota no se ve qué es: «Retiro de cajero» parece un gasto
      const transfer = item.type === 'TRANSFER' && item.note ? TEXT.transfer : '';
      const cards = { purchase: TEXT.byCard, payment: TEXT.cardPayment };
      return {
        ...row,
        tag: row.card ? cards[row.card] : transfer,
        // Dentro de una cuenta se ve cómo cambió su saldo, no si suma en los totales
        ...(this.of() ? this.moved(item) : {}),
      };
    }),
  );

  private moved({
    type,
    accountId,
    toAccountId,
    amount,
    toAmount,
    currency,
  }: Transaction): Pick<Described, 'amount' | 'tone'> {
    const base = this.active.workspace()?.baseCurrency;
    const transfer = type === 'TRANSFER';
    const leaves = type === 'EXPENSE' || (transfer && accountId === this.of());
    const other = this.catalog().accounts.find(({ id }) => id === toAccountId)?.currency;
    const shown = leaves || !transfer ? currency : (other ?? currency);
    const value = leaves ? -amount : transfer ? (toAmount ?? amount) : amount;
    return {
      amount: formatMoney(value, shown, { signed: true, symbol: shown !== base }),
      tone: transfer ? '' : type,
    };
  }
}
