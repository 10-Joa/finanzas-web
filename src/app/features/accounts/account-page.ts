import { Dialog } from '@angular/cdk/dialog';
import { Component, computed, effect, inject, input, resource, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { overview } from '../../core/accounts/overview';
import { ApiError } from '../../core/http/api-error';
import { loadNames } from '../../core/transactions/catalog';
import { TransactionList } from '../../core/transactions/transaction-list';
import { Transactions } from '../../core/transactions/transactions';
import { ActiveWorkspace } from '../../core/workspace/active-workspace';
import { Today } from '../../core/workspace/today';
import { Api } from '../../shared/api/api';
import { accountBalances, listCardMonths, listTransactions } from '../../shared/api/functions';
import { CardMonth, Transaction } from '../../shared/api/models';
import { accountTypeName } from '../../shared/format/account-names';
import { formatDate } from '../../shared/format/dates';
import { formatMoney } from '../../shared/format/money';
import { PLAIN_DIALOG } from '../../shared/ui/dialog-frame';
import { EmptyState } from '../../shared/ui/empty-state';
import { Figures } from '../../shared/ui/figures';
import { LoadState } from '../../shared/ui/load-state';
import { PageHeader } from '../../shared/ui/page-header';
import { Toaster } from '../../shared/ui/toast';
import { CardHistory } from './card-history';
import { cardDebts } from './credit-card';
import { owedStatement } from './pay-card';
import { PayCardData, PayCardDialog } from './pay-card-dialog';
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
  imports: [CardHistory, EmptyState, Figures, LoadState, PageHeader, RouterLink, TransactionList],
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
                [disabled]="!one.owes"
                [title]="one.owes ? '' : t.youDontOweAnythingOn"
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
        @if (one.debts.length > 0) {
          <app-figures [items]="one.debts" />
        }
        @for (balance of one.balances; track balance.label) {
          <p class="card balance">
            {{ balance.label }} <strong>{{ balance.amount }}</strong>
          </p>
        }
        @if (one.card) {
          <app-card-history
            [months]="all.cardMonths"
            [currency]="one.currency"
            [extra]="one.extra"
            [today]="today()"
          />
        }
        @if (all.pending.length > 0) {
          <section class="card" aria-labelledby="pending">
            <h2 id="pending">{{ t.pending }}</h2>
            <p class="hint">{{ t.theyDontChangeThisAccounts }}</p>
            <app-transaction-list [items]="all.pending" [catalog]="all.catalog" [of]="one.ids" />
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
            <app-transaction-list [items]="month.items" [catalog]="all.catalog" [of]="one.ids" />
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
            @for (opening of one.openings; track opening.amount) {
              <p class="opening">
                {{ opening.label }} <strong>{{ opening.amount }}</strong>
              </p>
            }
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
  private readonly dialog = inject(Dialog);
  private readonly router = inject(Router);
  private readonly toaster = inject(Toaster);
  protected readonly today = inject(Today).date;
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
      const found = catalog.accounts.find(({ id }) => id === accountId);
      return {
        catalog,
        balances,
        cardMonths:
          found?.type === 'CREDIT_CARD' && !found.mainCardId ? await this.monthsOf(accountId) : [],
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
    const { catalog, balances, cardMonths } = this.data.value();
    const found = catalog.accounts.find(({ id }) => id === this.accountId());
    if (!found) {
      return null;
    }
    const card = found.type === 'CREDIT_CARD';
    const base = this.active.workspace()?.baseCurrency ?? '';
    const row = card
      ? overview(catalog.accounts, balances, base).cards.find(({ id }) => id === found.id)
      : undefined;
    const balance = balances.find(({ accountId }) => accountId === found.id);
    // También archivada: sus movimientos se siguen viendo aquí
    const second = catalog.accounts.find(({ mainCardId }) => mainCardId === found.id);
    // Lo que se debe se dice en positivo, como en Cuentas
    const says = (amount: number, currency: string, plain: string, debt: string) =>
      card && amount <= 0
        ? { label: debt, amount: formatMoney(Math.abs(amount), currency) }
        : { label: card ? TEXT.creditBalance : plain, amount: formatMoney(amount, currency) };
    const due = owedStatement(cardMonths, this.today());
    return {
      id: found.id,
      card,
      archived: found.archived,
      label: catalog.names.get(found.id) ?? found.name,
      type: accountTypeName(found, catalog.types) + (found.archived ? TEXT.archived : ''),
      ids: [found.id, ...(second ? [second.id] : [])],
      currency: found.currency,
      extra: second?.currency,
      row,
      owes: !!balance?.debt || !!row?.extra?.debt || (!!row?.extra && !!due),
      debts: row
        ? cardDebts(row, base, due).map(({ label, amount }) => ({ label, value: amount }))
        : [],
      balances:
        !row && balance
          ? [says(balance.balance, found.currency, TEXT.todaysBalance, TEXT.todaysDebt)]
          : [],
      openings: [found, ...(second ? [second] : [])].map(({ openingBalance, currency }) =>
        says(
          openingBalance,
          currency,
          TEXT.openingBalanceAndCorrections,
          TEXT.openingDebtAndCorrections,
        ),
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
    // La segunda moneda de una tarjeta se ve dentro de ella
    effect(() => {
      const main = this.data.hasValue()
        ? this.data.value().catalog.accounts.find(({ id }) => id === this.accountId())?.mainCardId
        : undefined;
      if (main) {
        void this.router.navigate(['/accounts', main], { replaceUrl: true });
      }
    });
  }

  /** Si no se pueden leer, lo demás de la tarjeta se ve igual. */
  private async monthsOf(accountId: string): Promise<CardMonth[]> {
    try {
      return await firstValueFrom(this.api.invoke(listCardMonths, { accountId }));
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      return [];
    }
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
    const extra = card?.row?.extra;
    if (card?.row && extra) {
      const data: PayCardData = { card: { ...card.row, extra }, name: card.label };
      this.dialog.open(PayCardDialog, { ...PLAIN_DIALOG, data });
    } else if (card) {
      void this.transactions.open({
        heading: TEXT.pay(card.label),
        type: 'TRANSFER',
        toAccountId: card.id,
        arrives: card.row?.debt,
      });
    }
  }
}
