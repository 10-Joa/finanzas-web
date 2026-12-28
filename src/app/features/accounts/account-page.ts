import { Component, computed, inject, input, resource, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiError } from '../../core/http/api-error';
import { loadNames } from '../../core/transactions/catalog';
import { TransactionList } from '../../core/transactions/transaction-list';
import { Transactions } from '../../core/transactions/transactions';
import { ActiveWorkspace } from '../../core/workspace/active-workspace';
import { Api } from '../../shared/api/api';
import { accountBalances, listTransactions } from '../../shared/api/functions';
import { Transaction } from '../../shared/api/models';
import { accountTypeName } from '../../shared/format/account-names';
import { formatDate } from '../../shared/format/dates';
import { formatMoney } from '../../shared/format/money';
import { EmptyState } from '../../shared/ui/empty-state';
import { LoadState } from '../../shared/ui/load-state';
import { PageHeader } from '../../shared/ui/page-header';
import { Toaster } from '../../shared/ui/toast';
import { Value, texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    allAccounts: '‹ Todas las cuentas',
    account: 'Cuenta',
    youDontOweAnythingOn: 'No debes nada en esta tarjeta.',
    payCard: 'Pagar tarjeta',
    moveMoney: 'Mover dinero',
    transaction: '+ Movimiento',
    pending: 'Pendientes',
    theyDontChangeThisAccounts: 'Aún no cambian el saldo de esta cuenta.',
    transactions: 'Movimientos',
    nothingHasComeInOr: 'Todavía no entró ni salió nada.',
    withWhatCameInAnd:
      'Con + lo que entró y con − lo que salió. Una transferencia no es un gasto ni un ingreso: solo cambia de cuenta.',
    loading: 'Cargando…',
    viewOlderOnes: 'Ver más antiguos',
    thatAccountDoesntExist: 'Esa cuenta no existe',
    creditBalance: 'Saldo a favor',
    archived: ' · Archivada',
    todaysBalance: 'Saldo de hoy',
    todaysDebt: 'Deuda de hoy',
    openingBalanceAndCorrections: 'Saldo inicial y correcciones',
    openingDebtAndCorrections: 'Deuda inicial y correcciones',
    pay: (label: Value) => `Pagar ${label}`,
    itMayBeGone: 'Puede que se haya borrado, o que sea de otro espacio.',
  },
  en: {
    allAccounts: '‹ All accounts',
    account: 'Account',
    youDontOweAnythingOn: 'You don’t owe anything on this card.',
    payCard: 'Pay card',
    moveMoney: 'Move money',
    transaction: '+ Transaction',
    pending: 'Pending',
    theyDontChangeThisAccounts: 'They don’t affect this account’s balance yet.',
    transactions: 'Transactions',
    nothingHasComeInOr: 'No money in or out yet.',
    withWhatCameInAnd:
      '+ is money in, − is money out. A transfer isn’t an expense or income: it only moves money between accounts.',
    loading: 'Loading…',
    viewOlderOnes: 'View older',
    thatAccountDoesntExist: 'We can’t find that account',
    creditBalance: 'Credit balance',
    archived: ' · Archived',
    todaysBalance: 'Today’s balance',
    todaysDebt: 'You owe today',
    openingBalanceAndCorrections: 'Opening balance and adjustments',
    openingDebtAndCorrections: 'Opening debt and adjustments',
    pay: (label: Value) => `Pay ${label}`,
    itMayBeGone: 'It may have been deleted, or it may belong to another space.',
  },
});

/** Cuántos se piden de una vez. */
const PAGE = 50;

/** Una cuenta: cuánto hay y todo lo que entró y salió, también lo que se movió desde Metas, Semana o Resumen. */
@Component({
  selector: 'app-account-page',
  imports: [EmptyState, LoadState, PageHeader, RouterLink, TransactionList],
  template: `
    <a class="link" routerLink="/accounts">{{ t.allAccounts }}</a>
    <app-page-header [heading]="account()?.label ?? t.account" [subtitle]="account()?.type">
      @if (account(); as one) {
        @if (active.canEdit() && !one.archived) {
          <div class="buttons">
            @if (one.card) {
              <button
                type="button"
                class="btn btn-primary"
                [disabled]="!one.debt"
                [title]="one.debt ? '' : t.youDontOweAnythingOn"
                (click)="pay()"
              >
                {{ t.payCard }}
              </button>
            } @else if (canMove()) {
              <button type="button" class="btn btn-primary" (click)="move()">
                {{ t.moveMoney }}
              </button>
            }
            <button type="button" class="btn" (click)="transactions.open({ accountId: one.id })">
              {{ t.transaction }}
            </button>
          </div>
        }
      }
    </app-page-header>
    <app-load-state [of]="data" />
    @if (data.hasValue()) {
      @let all = data.value();
      @if (account(); as one) {
        @if (one.balance) {
          <p class="card balance">
            {{ one.balance.label }} <strong>{{ one.balance.amount }}</strong>
          </p>
        }
        @if (all.pending.length > 0) {
          <section class="card" aria-labelledby="pending">
            <h2 id="pending">{{ t.pending }}</h2>
            <p class="hint">{{ t.theyDontChangeThisAccounts }}</p>
            <app-transaction-list [items]="all.pending" [catalog]="all.catalog" [of]="one.id" />
          </section>
        }
        <section class="card" aria-labelledby="movements">
          <h2 id="movements">{{ t.transactions }}</h2>
          @if (all.items.length === 0) {
            <p class="hint">{{ t.nothingHasComeInOr }}</p>
          } @else {
            <p class="hint">
              {{ t.withWhatCameInAnd }}
            </p>
          }
          @for (month of months(); track month.name) {
            <h3>{{ month.name }}</h3>
            <app-transaction-list [items]="month.items" [catalog]="all.catalog" [of]="one.id" />
          }
          @if (all.next) {
            <button
              type="button"
              class="btn more"
              [attr.aria-disabled]="loading() || null"
              (click)="more()"
            >
              {{ loading() ? t.loading : t.viewOlderOnes }}
            </button>
          } @else {
            <p class="opening">
              {{ one.opening.label }} <strong>{{ one.opening.amount }}</strong>
            </p>
          }
        </section>
      } @else {
        <app-empty-state [heading]="t.thatAccountDoesntExist" [description]="t.itMayBeGone" />
      }
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--space-4);
    }
    app-load-state:empty {
      display: none;
    }
    app-page-header {
      margin: 0;
    }
    .link {
      justify-self: start;
    }
    .buttons {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
    }
    .balance,
    .opening {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      justify-content: space-between;
      gap: var(--space-2);
    }
    .balance strong {
      font-size: var(--text-h1);
    }
    .opening {
      padding-block-start: var(--space-3);
      border-block-start: 1px solid var(--color-border);
      font-weight: 600;
    }
    strong {
      font-variant-numeric: tabular-nums;
    }
    h3 {
      margin: var(--space-4) 0 var(--space-2);
      color: var(--color-text-muted);
      font-size: var(--text-sm);
    }
    .more {
      margin-block-start: var(--space-3);
    }
  `,
})
export class AccountPage {
  protected readonly t = TEXT;
  private readonly api = inject(Api);
  private readonly toaster = inject(Toaster);
  protected readonly transactions = inject(Transactions);
  protected readonly active = inject(ActiveWorkspace);
  /** De la dirección: `/accounts/:accountId`. */
  readonly accountId = input.required<string>();

  /** Cuántas veces se pidió más: al guardar un cambio se vuelve a traer lo mismo que se veía. */
  private pages = 1;
  protected readonly loading = signal(false);

  protected readonly data = resource({
    params: () => {
      const workspace = this.active.id();
      return workspace ? { workspace, accountId: this.accountId() } : undefined;
    },
    loader: async ({ params: { accountId } }) => {
      const [catalog, balances, pending, posted] = await Promise.all([
        loadNames(this.api, this.active),
        firstValueFrom(this.api.invoke(accountBalances)),
        firstValueFrom(
          this.api.invoke(listTransactions, { accountId, status: 'PLANNED', limit: 200 }),
        ),
        this.load(accountId, this.pages),
      ]);
      return {
        catalog,
        balance: balances.find((one) => one.accountId === accountId),
        // Primero lo que vence antes
        pending: pending.items.toSorted((a, b) => a.date.localeCompare(b.date)),
        ...posted,
      };
    },
  });

  protected readonly account = computed(() => {
    if (!this.data.hasValue()) {
      return null;
    }
    const { catalog, balance } = this.data.value();
    const found = catalog.accounts.find(({ id }) => id === this.accountId());
    if (!found) {
      return null;
    }
    const card = found.type === 'CREDIT_CARD';
    const money = (amount: number) => formatMoney(amount, found.currency);
    // Lo que se debe se dice en positivo, como en Cuentas
    const says = (amount: number, plain: string, debt: string) =>
      card && amount <= 0
        ? { label: debt, amount: money(Math.abs(amount)) }
        : { label: card ? TEXT.creditBalance : plain, amount: money(amount) };
    return {
      id: found.id,
      card,
      archived: found.archived,
      label: catalog.names.get(found.id) ?? found.name,
      type: accountTypeName(found, catalog.types) + (found.archived ? TEXT.archived : ''),
      debt: balance?.debt,
      balance: balance && says(balance.balance, TEXT.todaysBalance, TEXT.todaysDebt),
      opening: says(
        found.openingBalance,
        TEXT.openingBalanceAndCorrections,
        TEXT.openingDebtAndCorrections,
      ),
    };
  });
  protected readonly canMove = computed(
    () =>
      this.data.hasValue() &&
      this.data
        .value()
        .catalog.accounts.some(({ id, archived }) => !archived && id !== this.accountId()),
  );
  protected readonly months = computed(() => {
    const months = new Map<string, Transaction[]>();
    for (const one of this.data.hasValue() ? this.data.value().items : []) {
      const month = one.date.slice(0, 7);
      months.set(month, [...(months.get(month) ?? []), one]);
    }
    return [...months].map(([month, items]) => ({ name: formatDate(month, 'month'), items }));
  });

  constructor() {
    this.transactions.onChange(() => this.data.reload());
  }

  private async load(accountId: string, pages: number, cursor?: string) {
    const items: Transaction[] = [];
    let next = cursor;
    for (let i = 0; i < pages; i++) {
      const page = await firstValueFrom(
        this.api.invoke(listTransactions, {
          accountId,
          status: 'POSTED',
          limit: PAGE,
          cursor: next,
        }),
      );
      items.push(...page.items);
      next = page.nextCursor;
      if (!next) {
        break;
      }
    }
    return { items, next };
  }

  protected async more(): Promise<void> {
    if (this.loading() || !this.data.hasValue()) {
      return;
    }
    const before = this.data.value();
    this.loading.set(true);
    try {
      const older = await this.load(this.accountId(), 1, before.next);
      this.pages++;
      // Si mientras tanto se recargó, lo que llega ya no encaja con lo que se ve
      this.data.update((now) =>
        now === before
          ? { ...before, items: [...before.items, ...older.items], next: older.next }
          : now,
      );
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      this.toaster.show(error.message);
    } finally {
      this.loading.set(false);
    }
  }

  protected move(): void {
    this.transactions.moveMoney(this.accountId());
  }

  protected pay(): void {
    const card = this.account();
    if (card) {
      void this.transactions.open({
        heading: TEXT.pay(card.label),
        type: 'TRANSFER',
        toAccountId: card.id,
        arrives: card.debt,
      });
    }
  }
}
