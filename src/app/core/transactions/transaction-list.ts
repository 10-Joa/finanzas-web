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
    editOne: 'Editar ',
    edit: 'Editar',
    deleteOne: 'Eliminar ',
    deleteIt: 'Eliminar',
    transfer: 'Transferencia',
    byCard: 'Con tarjeta',
    cardPayment: 'Pago de tarjeta',
  },
  en: {
    editOne: 'Edit ',
    edit: 'Edit',
    deleteOne: 'Delete ',
    deleteIt: 'Delete',
    transfer: 'Transfer',
    byCard: 'Card',
    cardPayment: 'Card payment',
  },
});

/** Movimientos en filas: día, qué fue, en qué cuenta y cuánto, con «Editar» y «Eliminar» a la vista. Al tocar uno pendiente se confirma. */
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
            } @else {
              <p class="title">{{ row.title }}</p>
            }
            <p class="hint">
              {{ row.day }} · {{ row.detail }}
              @if (row.tag) {
                <span class="tag">{{ row.tag }}</span>
              }
            </p>
          </div>
          <strong [class]="row.tone">{{ row.amount }}</strong>
          @if (active.canEdit()) {
            <div class="buttons">
              <button
                type="button"
                class="btn"
                [attr.aria-label]="t.editOne + row.name"
                (click)="transactions.open({ original: row.transaction, card: row.card })"
              >
                {{ t.edit }}
              </button>
              <button
                type="button"
                class="btn btn-danger"
                [attr.aria-label]="t.deleteOne + row.name"
                (click)="transactions.askToRemove(row.transaction, undefined, row.card)"
              >
                {{ t.deleteIt }}
              </button>
            </div>
          }
        </li>
      }
    </ul>
  `,
  styles: `
    :host {
      display: block;
      container-type: inline-size;
    }
    li > div:first-child {
      flex: 1 1 0;
      min-inline-size: 0;
      overflow-wrap: anywhere;
    }
    .title {
      font-weight: 600;
    }
    .buttons {
      display: flex;
      gap: var(--space-2);

      .btn {
        padding-inline: var(--space-3);
        font-size: var(--text-sm);
      }
      /* Depende del sitio que tenga la lista, no de la pantalla: en el Resumen va en una columna estrecha */
      @container (width < 34rem) {
        flex: 1 0 100%;
        justify-content: flex-end;
      }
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

  /** La cuenta que se está viendo, o las dos de una tarjeta en dos monedas: una transferencia sale con lo que entró o salió de ella. */
  readonly of = input<string | readonly string[]>();

  protected readonly rows = computed(() =>
    this.items().map((item) => {
      const space = this.active.workspace();
      const row = describe(item, this.catalog(), space?.baseCurrency, space?.cardAccountingMode);
      // Con nota no se ve qué es: «Retiro de cajero» parece un gasto
      const transfer = item.type === 'TRANSFER' && item.note ? TEXT.transfer : '';
      const cards = { purchase: TEXT.byCard, payment: TEXT.cardPayment };
      // Dentro de una cuenta se ve cómo cambió su saldo, no si suma en los totales
      const shown = { ...row, ...(this.of() ? this.moved(item) : {}) };
      return {
        ...shown,
        tag: row.card ? cards[row.card] : transfer,
        name: `${row.title}, ${row.day}, ${shown.amount}`,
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
    const leaves = type === 'EXPENSE' || (transfer && !!this.of()?.includes(accountId));
    const other = this.catalog().accounts.find(({ id }) => id === toAccountId)?.currency;
    const shown = leaves || !transfer ? currency : (other ?? currency);
    const value = leaves ? -amount : transfer ? (toAmount ?? amount) : amount;
    return {
      amount: formatMoney(value, shown, { signed: true, symbol: shown !== base }),
      tone: transfer ? '' : type,
    };
  }
}
