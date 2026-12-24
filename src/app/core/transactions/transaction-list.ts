import { Component, computed, inject, input, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Api } from '../../shared/api/api';
import { accountBalances, confirmTransaction } from '../../shared/api/functions';
import { Transaction, TxType } from '../../shared/api/models';
import { DisplayableError, ErrorMessage } from '../../shared/ui/error-message';
import { Toaster } from '../../shared/ui/toast';
import { ActiveWorkspace } from '../workspace/active-workspace';
import { Catalog } from './catalog';
import { describe } from './describe';
import { shortMessage, shortOf } from './entry';
import { Transactions } from './transactions';

/** Cómo se dice que un pendiente ya ocurrió. */
const SETTLED: Record<TxType, string> = {
  EXPENSE: 'pagado',
  INCOME: 'recibido',
  TRANSFER: 'hecho',
};

/** Movimientos en filas: día, qué fue, en qué cuenta y cuánto. Al tocar uno se edita. */
@Component({
  selector: 'app-transaction-list',
  imports: [ErrorMessage],
  template: `
    <app-error-message [error]="error()" />
    <ul class="rows">
      @for (row of rows(); track row.transaction.id) {
        <li>
          <div>
            @if (active.canEdit()) {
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
            @if (settle() && active.canEdit()) {
              <button
                type="button"
                class="link"
                [attr.aria-label]="
                  'Marcar como ' + settled[row.transaction.type] + ': ' + row.title + ', ' + row.day
                "
                [attr.aria-disabled]="busy() || null"
                (click)="confirm(row.transaction)"
              >
                Marcar como {{ settled[row.transaction.type] }}
              </button>
            }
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
  private readonly api = inject(Api);
  private readonly toaster = inject(Toaster);
  protected readonly active = inject(ActiveWorkspace);
  protected readonly transactions = inject(Transactions);
  readonly items = input.required<readonly Transaction[]>();
  readonly catalog = input.required<Pick<Catalog, 'accounts' | 'names' | 'categories'>>();
  /** Son pendientes: cada uno se puede marcar como pagado. */
  readonly settle = input(false);

  protected readonly settled = SETTLED;
  protected readonly busy = signal(false);
  protected readonly error = signal<DisplayableError | null>(null);
  protected readonly rows = computed(() =>
    this.items().map((item) =>
      describe(item, this.catalog(), this.active.workspace()?.baseCurrency),
    ),
  );

  /** La misma regla que el formulario: lo que se paga tiene que alcanzar. */
  protected async confirm(transaction: Transaction): Promise<void> {
    if (this.busy()) {
      return;
    }
    const { id, type, accountId, amount, currency, date } = transaction;
    this.busy.set(true);
    this.error.set(null);
    try {
      const balances = await firstValueFrom(this.api.invoke(accountBalances));
      const available = shortOf(
        { type, accountId, amount: String(amount), pending: false },
        this.catalog(),
        new Map(balances.map((known) => [known.accountId, known.balance])),
      );
      if (available !== undefined) {
        const name = this.catalog().names.get(accountId) ?? '';
        this.error.set({ message: shortMessage(name, available, currency) });
        return;
      }
      const real = await firstValueFrom(this.api.invoke(confirmTransaction, { transactionId: id }));
      // Si su día aún no llegaba, el servidor lo cuenta desde hoy
      this.toaster.show(
        `Marcado como ${SETTLED[type]}${real.date === date ? '' : ' con fecha de hoy'}.`,
      );
      this.transactions.notify();
    } catch (error) {
      this.error.set(error as Error);
    } finally {
      this.busy.set(false);
    }
  }
}
