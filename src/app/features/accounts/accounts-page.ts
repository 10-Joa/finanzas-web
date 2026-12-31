import { Dialog } from '@angular/cdk/dialog';
import { Component, computed, inject, resource, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiError } from '../../core/http/api-error';
import { loadNames } from '../../core/transactions/catalog';
import { TransactionList } from '../../core/transactions/transaction-list';
import { Transactions } from '../../core/transactions/transactions';
import { ActiveWorkspace } from '../../core/workspace/active-workspace';
import { Today } from '../../core/workspace/today';
import { Api } from '../../shared/api/api';
import {
  accountBalances,
  deleteAccountType,
  listCardMonths,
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
import { owedStatement } from './pay-card';
import { PayCardData, PayCardDialog } from './pay-card-dialog';
import { StatementDialog, StatementDialogData } from './statement-dialog';
import { counted, texts, Value } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    accounts: 'Cuentas',
    balanceOpeningBalanceTransactions: 'Saldo = saldo inicial + movimientos',
    moveMoney: 'Mover dinero',
    newAccount: '+ Nueva cuenta',
    youDontHaveAnyAccounts: 'Aún no tienes cuentas',
    cashBanksAndSavings: 'Efectivo, bancos y ahorro',
    transactionsOf: 'Movimientos de ',
    transactions: 'Movimientos',
    editOne: 'Editar ',
    edit: 'Editar',
    creditCards: 'Tarjetas de crédito',
    theClosingAndDueDates: 'Las fechas de corte y pago se pueden ajustar mes a mes.',
    latestTransactions: 'Últimos movimientos',
    fromAllYourAccountsIncluding:
      'De todas tus cuentas, también lo que pasaste de una a otra o a tus metas. En «Movimientos» están todos los de cada cuenta.',
    archived: (archived: Value) => `Archivadas (${archived})`,
    theyDontCountInThe:
      'No suman en el total ni aparecen al registrar. Sus movimientos se conservan.',
    reactivateOne: 'Reactivar ',
    reactivate: 'Reactivar',
    deleteOne: 'Borrar ',
    deleteIt: 'Borrar',
    accountTypesYouCreated: (types: Value) => `Tipos de cuenta que creaste (${types})`,
    renameType: 'Cambiar nombre del tipo ',
    changeName: 'Cambiar nombre',
    deleteTheType: 'Borrar el tipo ',
    pay: (card: Value) => `Pagar ${card}`,
    purchaseWith: (card: Value) => `Compra con ${card}`,
    noAccounts: 'Sin cuentas',
    deleteTypeNamed: (name: Value) => `Borrar el tipo «${name}»`,
    itWillNoLongerShow:
      'Dejará de aparecer al crear cuentas. Solo se puede si ninguna cuenta lo usa.',
    youDeletedTheType: (name: Value) => `Borraste el tipo «${name}».`,
    isActiveAgain: (name: Value) => `«${name}» vuelve a estar activa.`,
    usedIn: ['cuenta', 'cuentas'],
    anAccountIs: 'Una cuenta es donde está tu dinero: tu efectivo, tus ahorros o una tarjeta.',
  },
  en: {
    accounts: 'Accounts',
    balanceOpeningBalanceTransactions: 'Balance = opening balance + transactions',
    moveMoney: 'Move money',
    newAccount: '+ New account',
    youDontHaveAnyAccounts: 'You don’t have any accounts yet',
    cashBanksAndSavings: 'Cash, bank accounts and savings',
    transactionsOf: 'Transactions for ',
    transactions: 'Transactions',
    editOne: 'Edit ',
    edit: 'Edit',
    creditCards: 'Credit cards',
    theClosingAndDueDates: 'You can adjust the closing and due dates for any month.',
    latestTransactions: 'Latest transactions',
    fromAllYourAccountsIncluding:
      'From all your accounts, including money you moved between them or to your goals. Tap “Transactions” to see everything in one account.',
    archived: (archived: Value) => `Archived (${archived})`,
    theyDontCountInThe:
      'They don’t count toward the total or show up when you add a transaction. Their transactions are kept.',
    reactivateOne: 'Unarchive ',
    reactivate: 'Unarchive',
    deleteOne: 'Delete ',
    deleteIt: 'Delete',
    accountTypesYouCreated: (types: Value) => `Your account types (${types})`,
    renameType: 'Rename type ',
    changeName: 'Rename',
    deleteTheType: 'Delete type ',
    pay: (card: Value) => `Pay ${card}`,
    purchaseWith: (card: Value) => `Purchase with ${card}`,
    noAccounts: 'No accounts',
    deleteTypeNamed: (name: Value) => `Delete the “${name}” type`,
    itWillNoLongerShow:
      'It won’t show up when you create an account. You can only delete it if no account uses it.',
    youDeletedTheType: (name: Value) => `You deleted the “${name}” type.`,
    isActiveAgain: (name: Value) => `“${name}” is no longer archived.`,
    usedIn: ['account', 'accounts'],
    anAccountIs: 'An account is wherever you keep money: cash, savings or a card.',
  },
});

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
    <app-page-header [heading]="t.accounts" [subtitle]="t.balanceOpeningBalanceTransactions">
      @if (active.canEdit()) {
        <div class="buttons">
          @if (canMove()) {
            <button type="button" class="btn btn-primary" (click)="transactions.moveMoney()">
              {{ t.moveMoney }}
            </button>
          }
          <button type="button" class="btn" [class.btn-primary]="!canMove()" (click)="edit()">
            {{ t.newAccount }}
          </button>
        </div>
      }
    </app-page-header>
    <app-load-state [of]="data" />
    @if (view(); as all) {
      @if (all.money.length + all.cards.length === 0) {
        <app-empty-state [heading]="t.youDontHaveAnyAccounts" [description]="t.anAccountIs" />
      }
      <div class="columns">
        @if (all.money.length > 0) {
          <section class="money" aria-labelledby="money">
            <h2 id="money">{{ t.cashBanksAndSavings }}</h2>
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
                      [attr.aria-label]="t.transactionsOf + account.name + ', ' + typeOf(account)"
                      >{{ t.transactions }}</a
                    >
                    @if (active.canEdit()) {
                      <button
                        type="button"
                        class="btn"
                        [attr.aria-label]="t.editOne + account.name + ', ' + typeOf(account)"
                        (click)="edit(account)"
                      >
                        {{ t.edit }}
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
            <h2 id="cards">{{ t.creditCards }}</h2>
            @for (card of all.cards; track card.id) {
              <app-credit-card
                class="card"
                [card]="card"
                [base]="currency()"
                [statementDue]="due().get(card.id)"
                [editable]="active.canEdit()"
                (edit)="edit(card)"
                (statement)="openStatement(card)"
                (pay)="pay(card)"
                (purchase)="purchase(card)"
              />
            }
            <p class="hint">{{ t.theClosingAndDueDates }}</p>
          </section>
        }
      </div>
      @if (latest().length > 0) {
        <section class="card latest" aria-labelledby="latest">
          <h2 id="latest">{{ t.latestTransactions }}</h2>
          <p class="hint">
            {{ t.fromAllYourAccountsIncluding }}
          </p>
          <app-transaction-list [items]="latest()" [catalog]="data.value()!.catalog" />
        </section>
      }
      @if (all.archived.length > 0) {
        <details>
          <summary>{{ t.archived(all.archived.length) }}</summary>
          <p class="hint">
            {{ t.theyDontCountInThe }}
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
                  [attr.aria-label]="t.transactionsOf + account.name + ', ' + typeOf(account)"
                  >{{ t.transactions }}</a
                >
                @if (active.canEdit()) {
                  <button
                    type="button"
                    class="btn"
                    [attr.aria-label]="t.reactivateOne + account.name + ', ' + typeOf(account)"
                    (click)="restore(account)"
                  >
                    {{ t.reactivate }}
                  </button>
                }
                @if (active.isOwner()) {
                  <button
                    type="button"
                    class="btn btn-danger"
                    [attr.aria-label]="t.deleteOne + account.name + ', ' + typeOf(account)"
                    (click)="remove(account)"
                  >
                    {{ t.deleteIt }}
                  </button>
                }
              </li>
            }
          </ul>
        </details>
      }
      @if (active.canEdit() && types().length > 0) {
        <details>
          <summary>{{ t.accountTypesYouCreated(types().length) }}</summary>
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
                  [attr.aria-label]="t.renameType + type.name"
                  (click)="rename(type)"
                >
                  {{ t.changeName }}
                </button>
                <button
                  type="button"
                  class="btn btn-danger"
                  [attr.aria-label]="t.deleteTheType + type.name"
                  (click)="removeType(type)"
                >
                  {{ t.deleteIt }}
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
  protected readonly t = TEXT;
  private readonly api = inject(Api);
  private readonly dialog = inject(Dialog);
  private readonly toaster = inject(Toaster);
  protected readonly transactions = inject(Transactions);
  protected readonly active = inject(ActiveWorkspace);
  private readonly today = inject(Today).date;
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
      ? overview(this.data.value().catalog.accounts, this.data.value().balances, this.currency())
      : null,
  );
  /** Lo que cobra el banco de las tarjetas en dos monedas. Si no se puede leer, se ve el aproximado. */
  private readonly months = resource({
    params: () => {
      const ids = (this.view()?.cards ?? []).flatMap(({ id, extra }) => (extra ? [id] : []));
      return ids.length > 0 ? { ids } : undefined;
    },
    loader: ({ params: { ids } }) =>
      Promise.all(
        ids.map(
          async (accountId) =>
            [
              accountId,
              await firstValueFrom(this.api.invoke(listCardMonths, { accountId })),
            ] as const,
        ),
      ),
  });
  protected readonly due = computed(
    () =>
      new Map(
        (this.months.hasValue() ? this.months.value() : []).map(([id, months]) => [
          id,
          owedStatement(months, this.today()),
        ]),
      ),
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
    const { extra } = card;
    if (extra) {
      const data: PayCardData = { card: { ...card, extra }, name: this.nameOf(card) };
      this.dialog.open(PayCardDialog, { ...PLAIN_DIALOG, data });
      return;
    }
    void this.transactions.open({
      heading: TEXT.pay(this.nameOf(card)),
      type: 'TRANSFER',
      toAccountId: card.id,
      arrives: card.debt,
    });
  }

  protected purchase(card: AccountRow): void {
    void this.transactions.open({
      heading: TEXT.purchaseWith(this.nameOf(card)),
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

  protected openStatement(card: AccountRow): void {
    const data: StatementDialogData = { ...card, name: this.nameOf(card) };
    this.dialog
      .open(StatementDialog, { ...PLAIN_DIALOG, data })
      .closed.subscribe(() => this.data.reload());
  }

  protected usedBy(type: CustomAccountType): string {
    const count = this.accounts().filter(({ customTypeId }) => customTypeId === type.id).length;
    return count === 0 ? TEXT.noAccounts : counted(count, TEXT.usedIn);
  }

  protected rename(type: CustomAccountType): void {
    this.dialog
      .open(AccountTypeDialog, { ...FORM_DIALOG, data: type })
      .closed.subscribe(() => this.data.reload());
  }

  protected removeType(type: CustomAccountType): void {
    askToConfirm(this.dialog, {
      heading: TEXT.deleteTypeNamed(type.name),
      message: TEXT.itWillNoLongerShow,
      action: TEXT.deleteIt,
      run: async () => {
        await firstValueFrom(this.api.invoke(deleteAccountType, { typeId: type.id }));
        this.toaster.show(TEXT.youDeletedTheType(type.name));
        this.data.reload();
      },
    });
  }

  protected async restore(account: Account): Promise<void> {
    this.error.set(null);
    try {
      await firstValueFrom(this.api.invoke(restoreAccount, { accountId: account.id }));
      this.toaster.show(TEXT.isActiveAgain(account.name));
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      this.error.set(error);
    }
    this.data.reload();
  }
}
