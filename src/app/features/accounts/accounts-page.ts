import { Dialog } from '@angular/cdk/dialog';
import { Component, computed, inject, resource, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiError } from '../../core/http/api-error';
import { loadNames } from '../../core/transactions/catalog';
import { TransactionList } from '../../core/transactions/transaction-list';
import { Transactions } from '../../core/transactions/transactions';
import { ActiveWorkspace } from '../../core/workspace/active-workspace';
import { Api } from '../../shared/api/api';
import {
  accountBalances,
  deleteAccountType,
  listTransactions,
  restoreAccount,
} from '../../shared/api/functions';
import { Account, CustomAccountType } from '../../shared/api/models';
import { accountLabels, accountTypeName } from '../../shared/format/account-names';
import { MoneyPipe } from '../../shared/format/money';
import { askToConfirm } from '../../shared/ui/confirm-dialog';
import { FORM_DIALOG, PLAIN_DIALOG } from '../../shared/ui/dialog-frame';
import { EmptyState } from '../../shared/ui/empty-state';
import { ErrorMessage } from '../../shared/ui/error-message';
import { LoadState } from '../../shared/ui/load-state';
import { PageHeader } from '../../shared/ui/page-header';
import { Toaster } from '../../shared/ui/toast';
import { AccountDialog, AccountDialogData } from './account-dialog';
import { AccountTypeDialog } from './account-type-dialog';
import { CreditCard } from './credit-card';
import { DeleteAccountDialog, DeleteAccountData } from './delete-account-dialog';
import { AccountRow, missingRates, overview } from '../../core/accounts/overview';
import { StatementDialog } from './statement-dialog';

/** Cuántos movimientos se ven aquí. */
const LATEST = 8;

@Component({
  selector: 'app-accounts-page',
  imports: [
    CreditCard,
    EmptyState,
    ErrorMessage,
    LoadState,
    MoneyPipe,
    PageHeader,
    RouterLink,
    TransactionList,
  ],
  template: `
    <app-page-header heading="Cuentas" subtitle="Saldo = saldo inicial + movimientos">
      @if (active.canEdit()) {
        <div class="buttons">
          @if (canMove()) {
            <button type="button" class="btn btn-primary" (click)="transactions.moveMoney()">
              Mover dinero
            </button>
          }
          <button type="button" class="btn" [class.btn-primary]="!canMove()" (click)="edit()">
            + Nueva cuenta
          </button>
        </div>
      }
    </app-page-header>
    <app-load-state [of]="data" />
    @if (view(); as all) {
      @if (all.money.length + all.cards.length === 0) {
        <app-empty-state
          heading="Aún no tienes cuentas"
          description="Una cuenta es donde está tu dinero: tu efectivo, tus ahorros o una tarjeta."
        />
      }
      <div class="columns">
        @if (all.money.length > 0) {
          <section class="money" aria-labelledby="money">
            <h2 id="money">Efectivo, bancos y ahorro</h2>
            <ul>
              @for (account of all.money; track account.id) {
                <li>
                  <div>
                    <span class="name">{{ account.name }}</span>
                    <span class="tag">{{ typeOf(account) }}</span>
                  </div>
                  <strong [class.negative]="account.balance < 0">{{
                    account.balance
                      | money: account.currency : { symbol: account.currency !== currency() }
                  }}</strong>
                  <div class="buttons">
                    <a
                      class="btn"
                      [routerLink]="['/accounts', account.id]"
                      [attr.aria-label]="'Movimientos de ' + account.name + ', ' + typeOf(account)"
                      >Movimientos</a
                    >
                    @if (active.canEdit()) {
                      <button
                        type="button"
                        class="btn"
                        [attr.aria-label]="'Editar ' + account.name + ', ' + typeOf(account)"
                        (click)="edit(account)"
                      >
                        Editar
                      </button>
                    }
                  </div>
                </li>
              }
              <li class="total">
                <strong>Total</strong>
                <strong [class.negative]="all.total < 0">{{
                  all.total | money: currency()
                }}</strong>
              </li>
            </ul>
            @if (all.excluded.length > 0) {
              <p class="hint">{{ missing() }}</p>
            }
          </section>
        }
        @if (all.cards.length > 0) {
          <section aria-labelledby="cards">
            <h2 id="cards">Tarjetas de crédito</h2>
            @for (card of all.cards; track card.id) {
              <app-credit-card
                class="card"
                [card]="card"
                [editable]="active.canEdit()"
                (edit)="edit(card)"
                (statement)="openStatement(card)"
                (pay)="pay(card)"
                (purchase)="purchase(card)"
              />
            }
            <p class="hint">Las fechas de corte y pago se pueden ajustar mes a mes.</p>
          </section>
        }
      </div>
      @if (latest().length > 0) {
        <section class="card latest" aria-labelledby="latest">
          <h2 id="latest">Últimos movimientos</h2>
          <p class="hint">
            De todas tus cuentas, también lo que pasaste de una a otra o a tus metas. En
            «Movimientos» están todos los de cada cuenta.
          </p>
          <app-transaction-list [items]="latest()" [catalog]="data.value()!.catalog" />
        </section>
      }
      @if (all.archived.length > 0) {
        <details>
          <summary>Archivadas ({{ all.archived.length }})</summary>
          <p class="hint">
            No suman en el total ni aparecen al registrar. Sus movimientos se conservan.
          </p>
          <app-error-message [error]="error()" />
          <ul class="rows">
            @for (account of all.archived; track account.id) {
              <li>
                <div>
                  <p>{{ account.name }}</p>
                  <p class="hint">{{ typeOf(account) }} · {{ account.currency }}</p>
                </div>
                <a
                  class="btn"
                  [routerLink]="['/accounts', account.id]"
                  [attr.aria-label]="'Movimientos de ' + account.name + ', ' + typeOf(account)"
                  >Movimientos</a
                >
                @if (active.canEdit()) {
                  <button
                    type="button"
                    class="btn"
                    [attr.aria-label]="'Reactivar ' + account.name + ', ' + typeOf(account)"
                    (click)="restore(account)"
                  >
                    Reactivar
                  </button>
                }
                @if (active.isOwner()) {
                  <button
                    type="button"
                    class="btn btn-danger"
                    [attr.aria-label]="'Borrar ' + account.name + ', ' + typeOf(account)"
                    (click)="remove(account)"
                  >
                    Borrar
                  </button>
                }
              </li>
            }
          </ul>
        </details>
      }
      @if (active.canEdit() && types().length > 0) {
        <details>
          <summary>Tipos de cuenta que creaste ({{ types().length }})</summary>
          <ul class="rows">
            @for (type of types(); track type.id) {
              <li>
                <div>
                  <p>{{ type.name }}</p>
                  <p class="hint">{{ usedBy(type) }}</p>
                </div>
                <button
                  type="button"
                  class="btn"
                  [attr.aria-label]="'Cambiar nombre del tipo ' + type.name"
                  (click)="rename(type)"
                >
                  Cambiar nombre
                </button>
                <button
                  type="button"
                  class="btn btn-danger"
                  [attr.aria-label]="'Borrar el tipo ' + type.name"
                  (click)="removeType(type)"
                >
                  Borrar
                </button>
              </li>
            }
          </ul>
        </details>
      }
    }
  `,
  styles: `
    .columns {
      display: grid;
      align-items: start;
      gap: var(--space-4);
      overflow-wrap: anywhere;

      > * {
        min-inline-size: 0;
      }

      > :only-child {
        grid-column: 1 / -1;
      }

      @media (width >= 1024px) {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }
    .latest {
      margin-block-start: var(--space-4);

      .hint {
        margin-block-end: var(--space-3);
      }
    }
    .buttons {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
    }
    .money .buttons .btn {
      padding-inline: var(--space-3);
      font-size: var(--text-sm);
    }
    h2 {
      margin-block-end: var(--space-2);
    }
    app-credit-card {
      margin-block-end: var(--space-3);
    }
    .money ul {
      display: grid;
      gap: var(--space-3);
      list-style: none;
    }
    .money li {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-3);
      padding: var(--space-2) var(--space-3);
      border: 1px solid var(--color-border);
      border-radius: var(--radius-card);
      background: var(--color-surface);
    }
    .money li > :first-child {
      display: flex;
      flex: 1 1 8rem;
      flex-wrap: wrap;
      align-items: center;
      gap: 0 var(--space-2);
      min-inline-size: 0;
    }
    .money li > strong {
      flex: none;
      font-variant-numeric: tabular-nums;
    }
    .total strong:last-child {
      color: var(--color-income);
    }
    strong.negative,
    .total strong.negative {
      color: var(--color-expense);
    }
    .name {
      display: inline-flex;
      align-items: center;
      min-block-size: var(--touch);
      font-weight: 600;
    }
    .money .hint {
      margin-block-start: var(--space-2);
    }
    /* Desde la tablet es una sola tarjeta con filas; en el celular, una tarjeta por cuenta */
    @media (width >= 768px) {
      .money {
        padding: var(--space-4);
        border: 1px solid var(--color-border);
        border-radius: var(--radius-card);
        background: var(--color-surface);
      }
      .money ul {
        gap: 0;
      }
      .money li {
        padding: var(--space-1) 0;
        border: 0;
        border-block-start: 1px solid var(--color-border);
        border-radius: 0;
      }
      .money .total {
        min-block-size: var(--touch);
      }
    }
    details {
      margin-block-start: var(--space-4);
    }
    summary {
      align-content: center;
      min-block-size: var(--touch);
      color: var(--color-primary-strong);
      font-weight: 600;
      cursor: pointer;
    }
    details ul {
      margin-block-start: var(--space-2);
    }
  `,
})
export class AccountsPage {
  private readonly api = inject(Api);
  private readonly dialog = inject(Dialog);
  private readonly toaster = inject(Toaster);
  protected readonly transactions = inject(Transactions);
  protected readonly active = inject(ActiveWorkspace);
  protected readonly currency = computed(() => this.active.workspace()?.baseCurrency ?? '');
  protected readonly error = signal<ApiError | null>(null);

  protected readonly data = resource({
    params: () => this.active.id() ?? undefined,
    loader: () =>
      Promise.all([
        loadNames(this.api, this.active),
        firstValueFrom(this.api.invoke(accountBalances)),
        firstValueFrom(this.api.invoke(listTransactions, { status: 'POSTED', limit: LATEST })),
      ]).then(([catalog, balances, { items }]) => ({ catalog, balances, latest: items })),
  });
  protected readonly view = computed(() =>
    this.data.hasValue()
      ? overview(this.data.value().catalog.accounts, this.data.value().balances)
      : null,
  );
  private readonly accounts = computed(() =>
    this.data.hasValue() ? this.data.value().catalog.accounts : [],
  );
  protected readonly types = computed(() =>
    this.data.hasValue() ? this.data.value().catalog.types : [],
  );
  protected readonly latest = computed(() =>
    this.data.hasValue() ? this.data.value().latest : [],
  );
  /** Hacen falta dos cuentas, y que de una pueda salir dinero propio. */
  protected readonly canMove = computed(() => {
    const { money = [], cards = [] } = this.view() ?? {};
    return money.length > 0 && money.length + cards.length > 1;
  });
  private readonly labels = computed(() => accountLabels(this.accounts(), this.types()));
  protected readonly typeOf = (account: Account) => accountTypeName(account, this.types());
  protected readonly missing = computed(() =>
    missingRates(this.view()?.excluded ?? [], this.currency(), (account) => this.nameOf(account)),
  );

  constructor() {
    this.transactions.onChange(() => this.data.reload());
  }

  private nameOf(account: Account): string {
    return this.labels().get(account.id) ?? account.name;
  }

  /** Pagar una tarjeta es pasar dinero propio a ella; propone toda la deuda. */
  protected pay(card: AccountRow): void {
    void this.transactions.open({
      heading: `Pagar ${this.nameOf(card)}`,
      type: 'TRANSFER',
      toAccountId: card.id,
      arrives: card.debt,
    });
  }

  protected purchase(card: AccountRow): void {
    void this.transactions.open({
      heading: `Compra con ${this.nameOf(card)}`,
      type: 'EXPENSE',
      accountId: card.id,
    });
  }

  protected edit(account?: AccountRow): void {
    const data: AccountDialogData = { account, types: this.types(), labels: this.labels() };
    this.dialog.open<'delete'>(AccountDialog, { ...FORM_DIALOG, data }).closed.subscribe((next) => {
      this.data.reload();
      if (account && next === 'delete') {
        this.remove(account);
      }
    });
  }

  protected remove(account: Account): void {
    const data: DeleteAccountData = { account, labels: this.labels() };
    this.dialog
      .open(DeleteAccountDialog, { ...PLAIN_DIALOG, data })
      .closed.subscribe(() => this.data.reload());
  }

  protected openStatement(card: Account): void {
    const data = { ...card, name: this.nameOf(card) };
    this.dialog.open(StatementDialog, { ...PLAIN_DIALOG, data });
  }

  protected usedBy(type: CustomAccountType): string {
    const count = this.accounts().filter(({ customTypeId }) => customTypeId === type.id).length;
    return count === 0 ? 'Sin cuentas' : count === 1 ? '1 cuenta' : `${count} cuentas`;
  }

  protected rename(type: CustomAccountType): void {
    this.dialog
      .open(AccountTypeDialog, { ...FORM_DIALOG, data: type })
      .closed.subscribe(() => this.data.reload());
  }

  protected removeType(type: CustomAccountType): void {
    askToConfirm(this.dialog, {
      heading: `Borrar el tipo «${type.name}»`,
      message: 'Dejará de aparecer al crear cuentas. Solo se puede si ninguna cuenta lo usa.',
      action: 'Borrar',
      run: async () => {
        await firstValueFrom(this.api.invoke(deleteAccountType, { typeId: type.id }));
        this.toaster.show(`Borraste el tipo «${type.name}».`);
        this.data.reload();
      },
    });
  }

  protected async restore(account: Account): Promise<void> {
    this.error.set(null);
    try {
      await firstValueFrom(this.api.invoke(restoreAccount, { accountId: account.id }));
      this.toaster.show(`«${account.name}» vuelve a estar activa.`);
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      this.error.set(error);
    }
    this.data.reload();
  }
}
