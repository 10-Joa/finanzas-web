import { Component, computed, inject, input, resource } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { missingRates, overview } from '../../core/accounts/overview';
import { reloadWhileArriving, upcoming } from '../../core/recurring/upcoming';
import { dueUntil } from '../../core/installments/due';
import { savedInAll } from '../../core/savings/saved';
import { loadNames } from '../../core/transactions/catalog';
import { NewTransactionButton } from '../../core/transactions/new-transaction-button';
import { staysOnCard } from '../../core/transactions/cards';
import { TransactionList } from '../../core/transactions/transaction-list';
import { SettleTitle } from '../../core/transactions/settle-title';
import { Transactions } from '../../core/transactions/transactions';
import { ActiveWorkspace } from '../../core/workspace/active-workspace';
import { Today } from '../../core/workspace/today';
import { Api } from '../../shared/api/api';
import {
  accountBalances,
  byCategoryReport,
  contributionTotals,
  listGoals,
  listPlans,
  listRates,
  listRules,
  listTransactions,
  monthlyReport,
} from '../../shared/api/functions';
import { Transaction } from '../../shared/api/models';
import {
  addMonths,
  BusinessDatePipe,
  formatDate,
  inSentence,
  isDate,
  monthRange,
} from '../../shared/format/dates';
import { MoneyPipe, formatMoney } from '../../shared/format/money';
import { EmptyState } from '../../shared/ui/empty-state';
import { Figure, Figures } from '../../shared/ui/figures';
import { ErrorMessage } from '../../shared/ui/error-message';
import { LoadState } from '../../shared/ui/load-state';
import { PageHeader } from '../../shared/ui/page-header';
import { PeriodNav } from '../../shared/ui/period-nav';
import { leftOver } from './left-over';
import { topCategories } from './top-categories';
import { PERCENT, listed, texts, Value } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    cardPurchasesArentHereTheyll:
      'Las compras con tarjeta no están aquí: serán un egreso cuando pagues la tarjeta. Las ves en Cuentas, dentro de la tarjeta.',
    balanceByAccount: 'Saldo por cuenta',
    whatThereIsTodayNot: 'Lo que hay hoy, no al final de ese mes.',
    pending: 'Pendientes',
    theyDontChangeYourBalances: 'Aún no cambian tus saldos.',
    upcomingRecurringItems: 'Fijos que vienen',
    recordedInAMinute: 'Se anota en un minuto',
    viewAllRecurringItems: 'Ver todos los fijos',
    installmentsDue: 'Cuotas por pagar',
    installmentOf: (number: Value, installmentsCount: Value, part: Value, dueDate: Value) =>
      `Cuota ${number} de ${installmentsCount} · ${part} ${dueDate}`,
    wasDueOn: 'venció el',
    dueOn: 'vence el',
    expensesByCategory: 'Gastos por categoría',
    theLongestBarIsWhat: 'La barra más larga es en lo que más gastaste.',
    andMoreFor: (others: Value, rest: Value) => `Y ${others} más, por ${rest}.`,
    latestTransactions: 'Últimos movimientos',
    viewByWeek: 'Ver por semanas',
    noTransactionsIn: 'Sin movimientos en ',
    summary: 'Resumen',
    totalLeft: 'Te queda en total',
    youSpent: (expense: Value, part: Value, value: Value) =>
      `Gastaste ${expense}${part} (${value} %)`,
    todayAccountsInAnotherCurrency: 'Hoy. Falta sumar cuentas en otra moneda.',
    todayAddingUpAllYour: (part: Value) => `Hoy, sumando todas tus cuentas${part}.`,
    withoutTheCards: ', sin las tarjetas',
    income: 'Ingresos',
    expenses: 'Egresos',
    balanceForTheMonth: 'Balance del mes',
    youSpentMoreThanCame: 'Gastaste más de lo que ingresó.',
    thatsOfWhatCameIn: (toFixed: Value) => `Es el ${toFixed} % de lo que ingresó.`,
    savedThisMonth: 'Ahorrado este mes',
    savedThatMonth: 'Ahorrado ese mes',
    isntIncludedTheresNoExchange: (value: Value) => `Falta sumar ${value}: no hay tipo de cambio.`,
    youWithdrewMoreFromYour: 'Retiraste de tus metas más de lo que pusiste.',
    inYourGoalsItIsnt: 'En tus metas. No es un gasto: sigue siendo tu dinero.',
    viewGoals: 'Ver metas',
    of: (total: Value) => ` de ${total}`,
    recordAndItShowsHere: 'Anota un gasto, un ingreso o una transferencia y aparecerá aquí.',
  },
  en: {
    cardPurchasesArentHereTheyll:
      'Card purchases aren’t included: they count as expenses when you pay the card. You can see them in Accounts, under the card.',
    balanceByAccount: 'Balance by account',
    whatThereIsTodayNot: 'Today’s balances, not the ones at the end of that month.',
    pending: 'Pending',
    theyDontChangeYourBalances: 'They don’t affect your balances yet.',
    upcomingRecurringItems: 'Upcoming recurring transactions',
    recordedInAMinute: 'Will be added in a minute',
    viewAllRecurringItems: 'View all recurring transactions',
    installmentsDue: 'Installments due',
    installmentOf: (number: Value, installmentsCount: Value, part: Value, dueDate: Value) =>
      `Installment ${number} of ${installmentsCount} · ${part} ${dueDate}`,
    wasDueOn: 'was due on',
    dueOn: 'due on',
    expensesByCategory: 'Expenses by category',
    theLongestBarIsWhat: 'The longer the bar, the more you spent.',
    andMoreFor: (others: Value, rest: Value) => `Plus ${others} more, for ${rest}.`,
    latestTransactions: 'Latest transactions',
    viewByWeek: 'View by week',
    noTransactionsIn: 'No transactions in ',
    summary: 'Summary',
    totalLeft: 'Money left',
    youSpent: (expense: Value, part: Value, value: Value) =>
      `You spent ${expense}${part} (${value}%)`,
    todayAccountsInAnotherCurrency: 'Today. Accounts in another currency aren’t included.',
    todayAddingUpAllYour: (part: Value) => `Today, across all your accounts${part}.`,
    withoutTheCards: ', not counting cards',
    income: 'Income',
    expenses: 'Expenses',
    balanceForTheMonth: 'Net for the month',
    youSpentMoreThanCame: 'You spent more than you earned.',
    thatsOfWhatCameIn: (toFixed: Value) => `That’s ${toFixed}% of your income.`,
    savedThisMonth: 'Saved this month',
    savedThatMonth: 'Saved that month',
    isntIncludedTheresNoExchange: (value: Value) =>
      `${value} isn’t included because there’s no exchange rate.`,
    youWithdrewMoreFromYour: 'You withdrew more from your goals than you put in.',
    inYourGoalsItIsnt: 'In your goals. It isn’t an expense: it’s still your money.',
    viewGoals: 'View goals',
    of: (total: Value) => ` of ${total}`,
    recordAndItShowsHere: 'Add an expense, income or transfer, and it will show up here.',
  },
});

const LATEST = 10;
const MOST_PLANNED = 2000;

/** Un mes: totales, en qué se gastó, saldos de hoy, últimos movimientos y pendientes. */
@Component({
  selector: 'app-summary-page',
  imports: [
    BusinessDatePipe,
    EmptyState,
    ErrorMessage,
    Figures,
    LoadState,
    MoneyPipe,
    NewTransactionButton,
    PageHeader,
    PeriodNav,
    SettleTitle,
    RouterLink,
    TransactionList,
  ],
  template: `
    <app-page-header [heading]="monthName()" [subtitle]="subtitle()">
      <div class="tools">
        <app-period-nav
          unit="month"
          [previous]="{ month: near(-1) }"
          [today]="{}"
          [next]="{ month: near(1) }"
        />
        <app-new-transaction-button />
      </div>
    </app-page-header>
    <app-load-state [of]="data" />
    @if (data.hasValue()) {
      @let all = data.value();
      <app-figures [items]="figures()" />
      @if (saved.error(); as failure) {
        <app-error-message class="note" [error]="failure" />
      }
      @if (cardNote()) {
        <p class="hint note">
          {{ t.cardPurchasesArentHereTheyll }}
        </p>
      }
      <div class="columns">
        @if (
          accounts().money.length + pending().length + fixed().length + due().length > 0 ||
          coming.error()
        ) {
          <div class="side">
            @if (accounts().money.length > 0) {
              <section class="card" aria-labelledby="balances">
                <h2 id="balances">{{ t.balanceByAccount }}</h2>
                @if (!isCurrent()) {
                  <p class="hint">{{ t.whatThereIsTodayNot }}</p>
                }
                <ul class="rows">
                  @for (account of accounts().money; track account.id) {
                    <li>
                      <span>{{ all.catalog.names.get(account.id) }}</span>
                      <strong [class.negative]="account.balance < 0">{{
                        account.balance
                          | money: account.currency : { symbol: account.currency !== base() }
                      }}</strong>
                    </li>
                  }
                  <li>
                    <strong>Total</strong>
                    <strong class="total" [class.negative]="accounts().total < 0">{{
                      accounts().total | money: base()
                    }}</strong>
                  </li>
                </ul>
                @if (accounts().excluded.length > 0) {
                  <p class="hint">{{ missing() }}</p>
                }
              </section>
            }
            @if (coming.error()) {
              <app-load-state [of]="coming" />
            }
            @if (pending().length > 0) {
              <section class="card" aria-labelledby="pending">
                <h2 id="pending">{{ t.pending }}</h2>
                <p class="hint">{{ t.theyDontChangeYourBalances }}</p>
                <app-transaction-list [items]="pending()" [catalog]="all.catalog" />
              </section>
            }
            @if (fixed().length > 0) {
              <section class="card" aria-labelledby="fixed">
                <h2 id="fixed">{{ t.upcomingRecurringItems }}</h2>
                <p class="hint">{{ t.theyDontChangeYourBalances }}</p>
                <ul class="rows">
                  @for (row of fixed(); track row.transaction.id) {
                    <li>
                      <div>
                        @if (row.next && !row.arriving) {
                          <app-settle-title [row]="row" />
                        } @else {
                          <p>{{ row.title }}</p>
                        }
                        <p class="hint">{{ row.day }} · {{ row.detail }}</p>
                        @if (row.arriving) {
                          <span class="tag">{{ t.recordedInAMinute }}</span>
                        }
                      </div>
                      <strong [class]="row.tone">{{ row.amount }}</strong>
                    </li>
                  }
                </ul>
                <a class="link" routerLink="/recurring">{{ t.viewAllRecurringItems }}</a>
              </section>
            }
            @if (due().length > 0) {
              <section class="card" aria-labelledby="due">
                <h2 id="due">{{ t.installmentsDue }}</h2>
                <ul class="rows">
                  @for (one of due(); track one.plan.id + one.installment.number) {
                    <li>
                      <div>
                        <a
                          class="link"
                          routerLink="/installments"
                          [queryParams]="{ plan: one.plan.id }"
                          >{{ one.plan.description }}</a
                        >
                        <p class="hint">
                          {{
                            t.installmentOf(
                              one.installment.number,
                              one.plan.installmentsCount,
                              one.overdue ? t.wasDueOn : t.dueOn,
                              one.installment.dueDate | businessDate
                            )
                          }}
                        </p>
                      </div>
                      <strong>{{
                        one.installment.estimatedAmount
                          | money: one.currency : { symbol: one.currency !== base() }
                      }}</strong>
                    </li>
                  }
                </ul>
              </section>
            }
          </div>
        }
        <div>
          @if (spending.error()) {
            <app-load-state [of]="spending" />
          }
          @if (top().rows.length > 0) {
            <section class="card" aria-labelledby="categories">
              <h2 id="categories">{{ t.expensesByCategory }}</h2>
              <p class="hint">{{ t.theLongestBarIsWhat }}</p>
              <ul class="bars">
                @for (row of top().rows; track $index) {
                  <li>
                    <span>{{ row.name }}</span>
                    <span class="track"><span [style.inline-size.%]="row.share"></span></span>
                    <strong>{{ row.amount | money: base() : { symbol: false } }}</strong>
                  </li>
                }
              </ul>
              @if (top().others > 0) {
                <p class="hint">{{ t.andMoreFor(top().others, top().rest | money: base()) }}</p>
              }
            </section>
          }
          <app-load-state [of]="latest" />
          @if (recent().length > 0) {
            <section class="card" aria-labelledby="latest">
              <h2 id="latest">{{ t.latestTransactions }}</h2>
              <app-transaction-list [items]="recent()" [catalog]="all.catalog" />
              <a class="link" routerLink="/week" [queryParams]="weekParams()">{{ t.viewByWeek }}</a>
            </section>
          } @else if (latest.hasValue()) {
            <app-empty-state
              [heading]="t.noTransactionsIn + inSentence(monthName())"
              [description]="t.recordAndItShowsHere"
            />
          }
        </div>
      </div>
    }
  `,
  styles: `
    .tools {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
    }
    .note {
      margin-block-start: var(--space-2);
    }
    .columns {
      display: grid;
      align-items: start;
      gap: var(--space-4);
      margin-block-start: var(--space-4);

      > * {
        display: grid;
        gap: var(--space-4);
        min-inline-size: 0;
      }

      > :only-child {
        grid-column: 1 / -1;
      }

      @media (width >= 1024px) {
        grid-template-columns: 2fr 1fr;

        /* En el celular, los saldos y los pendientes van antes que la lista larga; aquí, a la derecha */
        > .side {
          grid-column: 2;
          grid-row: 1;
        }
      }
    }
    h2,
    h2 + .hint {
      margin-block-end: var(--space-2);
    }
    .bars {
      display: grid;
      gap: var(--space-3);
      list-style: none;

      li {
        display: grid;
        grid-template-columns: minmax(0, 7rem) minmax(0, 1fr) minmax(4.5rem, auto);
        align-items: center;
        gap: var(--space-3);
        overflow-wrap: anywhere;
      }
      strong {
        text-align: end;
      }
    }
    .bars + .hint {
      margin-block-start: var(--space-3);
    }
    .track {
      overflow: hidden;
      block-size: 8px;
      border-radius: 4px;

      span {
        display: block;
        block-size: 100%;
        border-radius: 4px;
        background: var(--color-primary);
      }
    }
    .rows li {
      min-block-size: var(--touch);
    }
    strong {
      font-variant-numeric: tabular-nums;
    }
    .INCOME {
      color: var(--color-income);
    }
    .EXPENSE {
      color: var(--color-expense);
    }
    .total {
      color: var(--color-income);
    }
    .negative {
      color: var(--color-expense);
    }
  `,
})
export class SummaryPage {
  protected readonly t = TEXT;
  protected readonly inSentence = inSentence;
  private readonly api = inject(Api);
  private readonly active = inject(ActiveWorkspace);
  private readonly router = inject(Router);
  /** De la dirección: `?month=2026-11`. */
  readonly month = input<string>();

  protected readonly base = computed(() => this.active.workspace()?.baseCurrency ?? '');
  private readonly today = inject(Today).date;
  private readonly thisMonth = computed(() => this.today().slice(0, 7));
  private readonly shown = computed(() => {
    const wanted = this.month();
    return isDate(wanted, 'month') ? wanted : this.thisMonth();
  });
  protected readonly isCurrent = computed(() => this.shown() === this.thisMonth());
  protected readonly monthName = computed(() => formatDate(this.shown(), 'month'));
  protected readonly subtitle = computed(() =>
    [TEXT.summary, this.active.workspace()?.name].filter(Boolean).join(' · '),
  );
  protected readonly near = (months: number) => addMonths(this.shown(), months);
  protected readonly weekParams = computed(() =>
    this.isCurrent() ? {} : { date: `${this.shown()}-01`, view: 'month' },
  );

  private readonly period = computed(() => {
    const id = this.active.id();
    return id ? { id, month: this.shown(), current: this.isCurrent() } : undefined;
  });
  protected readonly data = resource({
    params: () => this.period(),
    loader: async ({ params: { month } }) => {
      const [catalog, balances, totals] = await Promise.all([
        loadNames(this.api, this.active),
        firstValueFrom(this.api.invoke(accountBalances)),
        firstValueFrom(this.api.invoke(monthlyReport, monthRange(month))),
      ]);
      return { catalog, balances, month: totals.months.at(0) };
    },
  });
  // Lo demás va aparte: si una petición tarda o falla, los saldos y las cifras se ven igual
  protected readonly spending = resource({
    params: () => this.period(),
    loader: async ({ params: { month } }) =>
      (await firstValueFrom(this.api.invoke(byCategoryReport, monthRange(month)))).rows,
  });
  protected readonly latest = resource({
    params: () => this.period(),
    loader: async ({ params: { month } }) =>
      (
        await firstValueFrom(
          // Se piden de más: las compras con tarjeta se ven en la tarjeta, y sin ellas quedarían pocos
          this.api.invoke(listTransactions, {
            ...monthRange(month),
            status: 'POSTED',
            limit: 100,
          }),
        )
      ).items,
  });
  protected readonly coming = resource({
    params: () => this.period(),
    loader: async ({ params: { month, current } }) => {
      const [pending, rules, plans] = await Promise.all([
        // En el mes en curso salen todos: también lo atrasado y lo que vence después
        this.planned(current ? {} : monthRange(month)),
        firstValueFrom(this.api.invoke(listRules)),
        this.active.hasModule('INSTALLMENTS') ? firstValueFrom(this.api.invoke(listPlans)) : [],
      ]);
      return { pending, rules, plans };
    },
  });
  protected readonly saved = resource({
    params: () => (this.active.hasModule('SAVINGS') ? this.period() : undefined),
    loader: ({ params: { month } }) => this.savings(month),
  });
  protected readonly recent = computed(() => {
    const mode = this.active.workspace()?.cardAccountingMode;
    const accounts = this.data.hasValue() ? this.data.value().catalog.accounts : [];
    return (this.latest.hasValue() ? this.latest.value() : [])
      .filter((one) => !staysOnCard(one, accounts, mode))
      .slice(0, LATEST);
  });
  /** Primero lo que vence antes; el servidor los da al revés. */
  protected readonly pending = computed(() =>
    this.coming.hasValue()
      ? this.coming.value().pending.toSorted((a, b) => a.date.localeCompare(b.date))
      : [],
  );
  /** Los fijos de ese mes que el servidor aún no anotó. */
  protected readonly fixed = computed(() => {
    if (!this.data.hasValue() || !this.coming.hasValue()) {
      return [];
    }
    const { catalog } = this.data.value();
    const { rules } = this.coming.value();
    const { from, to } = monthRange(this.shown());
    const today = this.today();
    const range = { from: this.isCurrent() ? undefined : from, to, today };
    return upcoming(
      rules,
      range,
      catalog,
      this.base(),
      this.active.workspace()?.cardAccountingMode,
    );
  });
  /** Las que vencen ese mes; en el mes en curso, también las atrasadas. */
  protected readonly due = computed(() => {
    if (!this.data.hasValue() || !this.coming.hasValue()) {
      return [];
    }
    const { catalog } = this.data.value();
    const { plans } = this.coming.value();
    const { from, to } = monthRange(this.shown());
    const today = this.today();
    return dueUntil(plans, { from: this.isCurrent() ? undefined : from, to, today }).map((due) => ({
      ...due,
      currency:
        catalog.accounts.find(({ id }) => id === due.plan.cardAccountId)?.currency ?? this.base(),
    }));
  });
  protected readonly accounts = computed(() =>
    this.data.hasValue()
      ? overview(
          this.data.value().catalog.accounts,
          this.data.value().balances,
          this.active.workspace()?.baseCurrency,
        )
      : overview([], []),
  );
  protected readonly missing = computed(() =>
    missingRates(this.accounts().excluded, this.base(), ({ name }) => name),
  );
  protected readonly cardNote = computed(
    () =>
      this.accounts().cards.length > 0 &&
      this.active.workspace()?.cardAccountingMode === 'ON_PAYMENT',
  );
  protected readonly top = computed(() =>
    topCategories(this.spending.hasValue() ? this.spending.value() : []),
  );
  protected readonly figures = computed((): Figure[] => {
    const month = this.data.hasValue() ? this.data.value().month : undefined;
    const { income = 0, expense = 0, net = 0, savingsRate } = month ?? {};
    const money = (amount: number) => formatMoney(amount, this.base());
    const { total, money: own, cards, excluded } = this.accounts();
    // Lo que hay es de hoy: solo se compara con lo gastado en el mes en curso
    const share = this.isCurrent() ? leftOver(total, expense) : undefined;
    const left: Figure = {
      label: TEXT.totalLeft,
      tone: total < 0 ? 'expense' : 'income',
      ...(share
        ? {
            value: `${share.left.toFixed(1)}${PERCENT}`,
            bar: {
              filled: share.spent,
              level: share.level,
              label: TEXT.youSpent(
                money(expense),
                share.had > 0 ? TEXT.of(money(share.had)) : '',
                share.spent.toFixed(1),
              ),
            },
            detail: money(total),
          }
        : { value: money(total) }),
      note:
        excluded.length > 0
          ? TEXT.todayAccountsInAnotherCurrency
          : TEXT.todayAddingUpAllYour(cards.length > 0 ? TEXT.withoutTheCards : ''),
    };
    return [
      { label: TEXT.income, value: money(income), tone: 'income' },
      { label: TEXT.expenses, value: money(expense), tone: 'expense' },
      {
        label: TEXT.balanceForTheMonth,
        value: money(net),
        tone: net < 0 ? 'expense' : undefined,
        note:
          net < 0
            ? TEXT.youSpentMoreThanCame
            : savingsRate === undefined
              ? undefined
              : TEXT.thatsOfWhatCameIn((savingsRate * 100).toFixed(1)),
      },
      ...(own.length > 0 ? [left] : []),
      ...this.savedFigure(),
    ];
  });

  /** Todos, de página en página: el servidor da primero los últimos, y los atrasados son los que más importan. */
  private async planned(range: { from?: string; to?: string }): Promise<Transaction[]> {
    const all: Transaction[] = [];
    let cursor: string | undefined;
    do {
      const query = { ...range, status: 'PLANNED' as const, limit: 200, cursor };
      const page = await firstValueFrom(this.api.invoke(listTransactions, query));
      all.push(...page.items);
      cursor = page.items.length > 0 ? page.nextCursor : undefined;
    } while (cursor && all.length < MOST_PLANNED);
    return all;
  }

  /** Lo aportado a las metas ese mes. Sin metas no se muestra. */
  private async savings(month: string) {
    const [goals, totals, rates] = await Promise.all([
      firstValueFrom(this.api.invoke(listGoals)),
      firstValueFrom(this.api.invoke(contributionTotals, { month })),
      firstValueFrom(this.api.invoke(listRates)),
    ]);
    if (goals.length === 0) {
      return undefined;
    }
    const all = goals.map(({ id, currency }) => ({
      currency,
      saved: totals.find(({ goalId }) => goalId === id)?.amount ?? 0,
    }));
    return savedInAll(all, month, rates, this.base());
  }

  private savedFigure(): Figure[] {
    const saved = this.saved.hasValue() ? this.saved.value() : undefined;
    if (!saved) {
      return [];
    }
    const { amount, missing } = saved;
    return [
      {
        label: this.isCurrent() ? TEXT.savedThisMonth : TEXT.savedThatMonth,
        value: formatMoney(amount, this.base()),
        tone: amount < 0 ? 'expense' : 'income',
        note:
          missing.length > 0
            ? TEXT.isntIncludedTheresNoExchange(listed(missing))
            : amount < 0
              ? TEXT.youWithdrewMoreFromYour
              : TEXT.inYourGoalsItIsnt,
        action: { label: TEXT.viewGoals, run: () => void this.router.navigate(['/goals']) },
      },
    ];
  }

  constructor() {
    const reload = () => {
      for (const one of [this.data, this.spending, this.latest, this.coming, this.saved]) {
        one.reload();
      }
    };
    inject(Transactions).onChange(reload);
    reloadWhileArriving(this.fixed, reload);
  }
}
