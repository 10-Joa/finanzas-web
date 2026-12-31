import { Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CardMonth } from '../../shared/api/models';
import { currencyWord, otherCurrency } from '../../shared/format/currency-word';
import { MoneyPipe, formatMoney } from '../../shared/format/money';
import { AccountRow } from '../../core/accounts/overview';
import { bankHost } from './bank-link';
import { Value, texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    anotherTab: ' (otra pestaña)',
    openBank: 'Abrir banco',
    payOne: 'Pagar ',
    youDontOweAnythingOn: 'No debes nada en esta tarjeta.',
    pay: 'Pagar',
    purchaseWith: 'Compra con ',
    purchase: '+ Compra',
    statementOf: 'Estado de cuenta de ',
    statement: 'Estado de cuenta',
    transactionsOf: 'Movimientos de ',
    transactions: 'Movimientos',
    editOne: 'Editar ',
    edit: 'Editar',
    creditBalance: 'Saldo a favor',
    debt: 'Deuda',
    debtIn: (word: Value) => `Deuda en ${word}`,
    creditIn: (word: Value) => `Saldo a favor en ${word}`,
    total: 'Deuda total',
    approximateTotal: 'Deuda total aproximada',
    totalFromTheBank: 'Total según el banco',
    noRateYet: 'falta el tipo de cambio',
    limit: 'Límite',
    closingDue: 'Corte / pago',
    youUsed: 'Usaste el ',
    ofTheLimit: ' % del límite',
    day: (value: Value) => `día ${value}`,
  },
  en: {
    anotherTab: ' (opens in a new tab)',
    openBank: 'Bank website',
    payOne: 'Pay ',
    youDontOweAnythingOn: 'You don’t owe anything on this card.',
    pay: 'Pay',
    purchaseWith: 'Purchase with ',
    purchase: '+ Purchase',
    statementOf: 'Statement for ',
    statement: 'Statement',
    transactionsOf: 'Transactions for ',
    transactions: 'Transactions',
    editOne: 'Edit ',
    edit: 'Edit',
    creditBalance: 'Credit balance',
    debt: 'You owe',
    debtIn: (word: Value) => `You owe in ${word}`,
    creditIn: (word: Value) => `Credit balance in ${word}`,
    total: 'Total you owe',
    approximateTotal: 'Approximate total you owe',
    totalFromTheBank: 'Total from your bank',
    noRateYet: 'no exchange rate yet',
    limit: 'Limit',
    closingDue: 'Closing / due',
    youUsed: 'You’ve used ',
    ofTheLimit: '% of your limit',
    day: (value: Value) => `day ${value}`,
  },
});

export interface CardFigure {
  label: string;
  amount: string;
}

/** Lo que se debe en cada moneda, aunque en una no haya nada, y las dos juntas: lo que cobra el banco, o un aproximado. */
export function cardDebts(card: AccountRow, base: string, due?: CardMonth): CardFigure[] {
  const { currency, debtBase } = card;
  const other = otherCurrency(currency, base);
  const extra = card.extra ?? (other ? { currency: other, balance: 0, debt: 0 } : undefined);
  const says = ({ balance, debt, ...one }: Pick<AccountRow, 'balance' | 'debt' | 'currency'>) => ({
    label: extra
      ? (balance > 0 ? TEXT.creditIn : TEXT.debtIn)(currencyWord(one.currency))
      : balance > 0
        ? TEXT.creditBalance
        : TEXT.debt,
    amount: formatMoney(balance > 0 ? balance : debt, one.currency),
  });
  if (!extra) {
    return [says(card)];
  }
  const total = due?.totalAmount
    ? { label: TEXT.totalFromTheBank, amount: formatMoney(due.totalAmount, currency) }
    : {
        label: extra.debt === 0 && currency === base ? TEXT.total : TEXT.approximateTotal,
        amount: debtBase === undefined ? TEXT.noRateYet : formatMoney(debtBase, base),
      };
  return [says(card), says(extra), total];
}

/** Una tarjeta de crédito: deuda, límite, fechas y cuánto del límite está usado. */
@Component({
  selector: 'app-credit-card',
  imports: [MoneyPipe, RouterLink],
  template: `
    <header>
      <strong>{{ card().name }}</strong>
      <div class="buttons">
        @if (bank(); as host) {
          <a
            class="btn"
            target="_blank"
            rel="noopener noreferrer"
            [href]="card().paymentUrl"
            [attr.aria-label]="t.openBank + ' · ' + host + ', ' + card().name + t.anotherTab"
            >{{ t.openBank }} · {{ host }}</a
          >
        }
        @if (editable()) {
          <button
            type="button"
            class="btn btn-primary"
            [attr.aria-label]="t.payOne + card().name"
            [disabled]="!owes()"
            [title]="owes() ? '' : t.youDontOweAnythingOn"
            (click)="pay.emit()"
          >
            {{ t.pay }}
          </button>
          <button
            type="button"
            class="btn"
            [attr.aria-label]="t.purchaseWith + card().name"
            (click)="purchase.emit()"
          >
            {{ t.purchase }}
          </button>
        }
        <button
          type="button"
          class="btn"
          [attr.aria-label]="t.statementOf + card().name"
          (click)="statement.emit()"
        >
          {{ t.statement }}
        </button>
        <a
          class="btn"
          [routerLink]="['/accounts', card().id]"
          [attr.aria-label]="t.transactionsOf + card().name"
          >{{ t.transactions }}</a
        >
        @if (editable()) {
          <button
            type="button"
            class="btn"
            [attr.aria-label]="t.editOne + card().name"
            (click)="edit.emit()"
          >
            {{ t.edit }}
          </button>
        }
      </div>
    </header>
    <dl>
      @for (debt of debts(); track debt.label) {
        <div>
          <dt>{{ debt.label }}</dt>
          <dd>{{ debt.amount }}</dd>
        </div>
      }
      <div>
        <dt>{{ t.limit }}</dt>
        <dd>{{ card().creditLimit | money: card().currency }}</dd>
      </div>
      <div>
        <dt>{{ t.closingDue }}</dt>
        <dd>{{ days() }}</dd>
      </div>
    </dl>
    @if (card().used !== undefined) {
      <div class="track" role="img" [attr.aria-label]="t.youUsed + card().used + t.ofTheLimit">
        <div [class.over]="card().used! > 100" [style.inline-size.%]="card().used"></div>
      </div>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    header,
    .buttons {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2);
    }
    header {
      justify-content: space-between;
    }
    header > :first-child {
      min-inline-size: 0;
      color: var(--color-text);
      font-size: var(--text-h2);
      font-weight: 700;
      text-align: start;
    }
    dl {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2) var(--space-4);
      margin: var(--space-2) 0 0;
    }
    dt {
      color: var(--color-text-muted);
      font-size: var(--text-sm);
    }
    dd {
      margin: 0;
      font-weight: 700;
    }
    .track {
      block-size: 8px;
      margin-block-start: var(--space-3);
      overflow: hidden;
      border-radius: 4px;
      background: var(--color-track);
    }
    .track > div {
      max-inline-size: 100%;
      block-size: 100%;
      border-radius: inherit;
      background: var(--color-primary);
    }
    .track > .over {
      background: var(--color-expense);
    }
  `,
})
export class CreditCard {
  protected readonly t = TEXT;
  protected readonly bank = computed(() => bankHost(this.card().paymentUrl));
  readonly card = input.required<AccountRow>();
  /** El último periodo cerrado, si se sabe lo que cobra el banco y falta pagarlo. */
  readonly statementDue = input<CardMonth>();
  /** La moneda del espacio. */
  readonly base = input('');
  readonly editable = input(false);
  readonly edit = output();
  readonly statement = output();
  readonly pay = output();
  readonly purchase = output();
  protected readonly owes = computed(() => {
    const { debt, extra } = this.card();
    return debt > 0 || (extra?.debt ?? 0) > 0 || !!this.statementDue();
  });
  protected readonly debts = computed(() =>
    cardDebts(this.card(), this.base(), this.statementDue()),
  );
  protected readonly days = computed(() => {
    const { closingDay, dueDay } = this.card();
    const day = (value?: number) => (value ? TEXT.day(value) : '—');
    return closingDay || dueDay ? `${day(closingDay)} / ${day(dueDay)}` : '—';
  });
}
