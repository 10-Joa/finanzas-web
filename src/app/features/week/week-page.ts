import { Component, computed, inject, input, resource } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { reloadWhileArriving, upcoming } from '../../core/recurring/upcoming';
import { loadNames } from '../../core/transactions/catalog';
import { describe } from '../../core/transactions/describe';
import { NewTransactionButton } from '../../core/transactions/new-transaction-button';
import { Settle, settleHint } from '../../core/transactions/settle';
import { Transactions } from '../../core/transactions/transactions';
import { ActiveWorkspace } from '../../core/workspace/active-workspace';
import { Today } from '../../core/workspace/today';
import { Api } from '../../shared/api/api';
import { listRules, weeklyReport } from '../../shared/api/functions';
import {
  addDays,
  addMonths,
  formatDate,
  formatWeek,
  isDate,
  startOfWeek,
} from '../../shared/format/dates';
import { MoneyPipe, formatMoney } from '../../shared/format/money';
import { Figure, Figures } from '../../shared/ui/figures';
import { LoadState } from '../../shared/ui/load-state';
import { PageHeader } from '../../shared/ui/page-header';
import { PeriodNav } from '../../shared/ui/period-nav';
import { staysOnCard } from '../../core/transactions/cards';
import { MARKS, markOf, weekOf } from './week';
import { Value, texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    viewBy: 'Ver por',
    week: 'Semana',
    month: 'Mes',
    weeksOfTheMonth: 'Semanas del mes',
    income: 'Ingresos',
    expenses: 'Egresos',
    net: 'Neto',
    weeksAreShownInFull:
      'Las semanas salen completas: la primera y la última pueden incluir días de otro mes.',
    today: 'Hoy',
    noTransactions: 'Sin movimientos',
    edit: 'Editar',
    cardPurchasesThisWeek: 'Compras con tarjeta de esta semana',
    theyArentAnExpenseYet: 'No son un egreso todavía: lo serán cuando pagues la tarjeta.',
    weekOf: (start: Value) => `Semana ${start}`,
    byWeek: 'Por semanas',
    recordedInAMinute: 'Se anota en un minuto',
    netForTheWeek: 'Neto de la semana',
    averageDailySpending: 'Gasto diario promedio',
  },
  en: {
    viewBy: 'View by',
    week: 'Week',
    month: 'Month',
    weeksOfTheMonth: 'Weeks of the month',
    income: 'Income',
    expenses: 'Expenses',
    net: 'Net',
    weeksAreShownInFull:
      'Weeks are shown in full: the first and the last may include days from another month.',
    today: 'Today',
    noTransactions: 'No transactions',
    edit: 'Edit',
    cardPurchasesThisWeek: 'Card purchases this week',
    theyArentAnExpenseYet: 'They’re not expenses yet: they will be when you pay the card.',
    weekOf: (start: Value) => `${start}`,
    byWeek: 'By week',
    recordedInAMinute: 'Will be added in a minute',
    netForTheWeek: 'Net for the week',
    averageDailySpending: 'Average daily spending',
  },
});

/** Una semana día por día, o las semanas de un mes con sus totales. La fecha va en la dirección. */
@Component({
  selector: 'app-week-page',
  imports: [
    Figures,
    LoadState,
    MoneyPipe,
    NewTransactionButton,
    NgTemplateOutlet,
    PageHeader,
    PeriodNav,
    RouterLink,
  ],
  template: `
    <app-page-header [heading]="heading()" [subtitle]="subtitle()">
      <div class="tools">
        <app-period-nav
          [unit]="byMonth() ? 'month' : 'week'"
          [previous]="go(-1)"
          [today]="{ view: view() }"
          [next]="go(1)"
        />
        <nav [attr.aria-label]="t.viewBy" class="views">
          <a
            class="btn"
            [routerLink]="[]"
            [queryParams]="{ date: day() }"
            [attr.aria-current]="byMonth() ? null : 'true'"
            >{{ t.week }}</a
          >
          <a
            class="btn"
            [routerLink]="[]"
            [queryParams]="{ date: day(), view: 'month' }"
            [attr.aria-current]="byMonth() ? 'true' : null"
            >{{ t.month }}</a
          >
        </nav>
        <app-new-transaction-button />
      </div>
    </app-page-header>
    <app-load-state [of]="data" />
    @if (byMonth()) {
      @if (data.hasValue()) {
        <section class="card" aria-labelledby="weeks">
          <h2 id="weeks">{{ t.weeksOfTheMonth }}</h2>
          <ul class="rows">
            @for (week of data.value().report.weeks; track week.weekStart) {
              <li>
                <a class="link" [routerLink]="[]" [queryParams]="{ date: week.weekStart }">
                  {{ weekName(week.weekStart) }}
                </a>
                <dl>
                  <div>
                    <dt>{{ t.income }}</dt>
                    <dd class="INCOME">{{ week.income | money: base() }}</dd>
                  </div>
                  <div>
                    <dt>{{ t.expenses }}</dt>
                    <dd class="EXPENSE">{{ week.expense | money: base() }}</dd>
                  </div>
                  <div>
                    <dt>{{ t.net }}</dt>
                    <dd [class.EXPENSE]="week.net < 0">{{ week.net | money: base() }}</dd>
                  </div>
                </dl>
              </li>
            }
          </ul>
          <p class="hint">
            {{ t.weeksAreShownInFull }}
          </p>
        </section>
      }
    } @else if (data.hasValue()) {
      <div class="week">
        <app-figures [items]="figures()" />
        <div class="days">
          @for (day of days(); track day.date) {
            <section [attr.aria-labelledby]="'day-' + day.date">
              <h2
                [id]="'day-' + day.date"
                [attr.aria-current]="day.date === today() ? 'date' : null"
              >
                {{ day.name }}
                @if (day.date === today()) {
                  <span class="hint">{{ t.today }}</span>
                }
              </h2>
              @if (day.rows.length === 0) {
                <p class="hint none">{{ t.noTransactions }}</p>
              } @else {
                <ul>
                  @for (row of day.rows; track row.transaction.id) {
                    <li>
                      @if (row.hint) {
                        <button
                          type="button"
                          class="entry"
                          [attr.aria-disabled]="settle.opening() || null"
                          (click)="settle.open(row)"
                        >
                          <ng-container [ngTemplateOutlet]="entry" />
                        </button>
                      } @else if (row.mark === 'fixed') {
                        <a class="entry" routerLink="/recurring">
                          <ng-container [ngTemplateOutlet]="entry" />
                        </a>
                      } @else if (active.canEdit()) {
                        <button
                          type="button"
                          class="entry"
                          (click)="transactions.open({ original: row.transaction, card: row.card })"
                        >
                          <span class="unseen">{{ t.edit }} </span>
                          <ng-container [ngTemplateOutlet]="entry" />
                        </button>
                      } @else {
                        <div class="entry"><ng-container [ngTemplateOutlet]="entry" /></div>
                      }
                      <ng-template #entry>
                        <span class="title">{{ row.title }}</span>
                        <strong [class]="row.tone">{{ row.amount }}</strong>
                        <span class="hint">{{ row.detail }}</span>
                        @for (tag of row.tags; track tag) {
                          <span class="tag">{{ tag }}</span>
                        }
                        @if (row.hint) {
                          <span class="tag">{{ row.hint }}</span>
                        }
                      </ng-template>
                    </li>
                  }
                </ul>
              }
            </section>
          }
        </div>
        @if (onCards().length > 0) {
          <section class="notice" aria-labelledby="on-cards">
            <h2 id="on-cards">{{ t.cardPurchasesThisWeek }}</h2>
            <p>{{ t.theyArentAnExpenseYet }}</p>
            @for (card of onCards(); track card.id) {
              <a class="link" [routerLink]="['/accounts', card.id]"
                >{{ card.name }} ({{ card.rows.length }})</a
              >
              <ul>
                @for (row of card.rows; track row.transaction.id) {
                  <li>
                    @if (active.canEdit()) {
                      <button
                        type="button"
                        class="entry"
                        (click)="transactions.open({ original: row.transaction, card: row.card })"
                      >
                        <span class="unseen">{{ t.edit }} </span>
                        <ng-container [ngTemplateOutlet]="purchase" />
                      </button>
                    } @else {
                      <div class="entry"><ng-container [ngTemplateOutlet]="purchase" /></div>
                    }
                    <ng-template #purchase>
                      <span class="title">{{ row.title }}</span>
                      <strong>{{ row.amount }}</strong>
                      <span class="hint">{{ row.day }}</span>
                    </ng-template>
                  </li>
                }
              </ul>
            }
          </section>
        }
        @if (notes().length > 0) {
          <ul class="notes hint">
            @for (note of notes(); track note.label) {
              <li>
                <strong>{{ note.label }}:</strong> {{ note.note }}
              </li>
            }
          </ul>
        }
      </div>
    }
  `,
  styleUrl: './week-page.scss',
})
export class WeekPage {
  protected readonly t = TEXT;
  private readonly api = inject(Api);
  protected readonly active = inject(ActiveWorkspace);
  protected readonly transactions = inject(Transactions);
  protected readonly settle = inject(Settle);
  /** De la dirección: `?date=2026-12-07&view=month`. */
  readonly date = input<string>();
  readonly view = input<string>();

  protected readonly weekName = formatWeek;
  protected readonly byMonth = computed(() => this.view() === 'month');
  protected readonly base = computed(() => this.active.workspace()?.baseCurrency ?? '');
  protected readonly today = inject(Today).date;
  protected readonly day = computed(() => {
    const wanted = this.date();
    return isDate(wanted) ? wanted : this.today();
  });
  private readonly month = computed(() => this.day().slice(0, 7));
  private readonly start = computed(() =>
    startOfWeek(this.day(), this.active.workspace()?.weekStartsOn ?? 'MONDAY'),
  );

  protected readonly heading = computed(() =>
    this.byMonth() ? formatDate(this.month(), 'month') : TEXT.weekOf(formatWeek(this.start())),
  );
  protected readonly subtitle = computed(() =>
    [this.byMonth() ? TEXT.byWeek : this.start().slice(0, 4), this.active.workspace()?.name]
      .filter(Boolean)
      .join(' · '),
  );

  protected readonly data = resource({
    params: () => {
      const id = this.active.id();
      return id ? { id, month: this.month() } : undefined;
    },
    loader: async ({ params: { month } }) => {
      const [catalog, report, rules] = await Promise.all([
        loadNames(this.api, this.active),
        firstValueFrom(this.api.invoke(weeklyReport, { month })),
        firstValueFrom(this.api.invoke(listRules)),
      ]);
      return { catalog, report, rules };
    },
  });

  private readonly week = computed(() =>
    this.data.hasValue() ? weekOf(this.data.value().report, this.start()) : null,
  );
  /** Los fijos de esta semana que aún no son movimientos. */
  private readonly fixed = computed(() => {
    if (!this.data.hasValue()) {
      return [];
    }
    const { rules, catalog } = this.data.value();
    const range = { from: this.start(), to: addDays(this.start(), 6), today: this.today() };
    return upcoming(
      rules,
      range,
      catalog,
      this.base(),
      this.active.workspace()?.cardAccountingMode,
    );
  });
  protected readonly days = computed(() => {
    const week = this.week();
    if (!week || !this.data.hasValue()) {
      return [];
    }
    const { catalog } = this.data.value();
    const canEdit = this.active.canEdit();
    const mode = this.active.workspace()?.cardAccountingMode ?? 'ON_PAYMENT';
    return week.days.map(({ date, transactions }) => ({
      date,
      name: formatDate(date, 'weekday'),
      rows: [
        ...transactions
          .filter((one) => !staysOnCard(one, catalog.accounts, mode))
          .map((transaction) => {
            const mark = markOf(transaction, catalog.accounts, mode);
            const project = catalog.projects.find(({ id }) => id === transaction.projectId)?.name;
            return {
              // El proyecto ya sale como etiqueta
              ...describe(transaction, { ...catalog, projects: undefined }, this.base(), mode),
              mark,
              hint: canEdit && mark === 'planned' ? settleHint({ transaction }) : '',
              tags: [mark && MARKS[mark].label, project].filter((tag) => tag !== undefined),
            };
          }),
        ...this.fixed()
          .filter(({ transaction }) => transaction.date === date)
          .map(({ arriving, next, ...row }) => ({
            ...row,
            hint: canEdit && next && !arriving ? settleHint(row) : '',
            mark: 'fixed' as const,
            tags: [MARKS.fixed.label, ...(arriving ? [TEXT.recordedInAMinute] : [])],
          })),
      ],
    }));
  });
  /** Las compras que no salen en su día: cuáles hay en cada tarjeta, para abrirlas desde aquí. */
  protected readonly onCards = computed(() => {
    const week = this.week();
    if (!week || !this.data.hasValue()) {
      return [];
    }
    const { catalog } = this.data.value();
    const mode = this.active.workspace()?.cardAccountingMode;
    const hidden = week.days
      .flatMap(({ transactions }) => transactions)
      .filter((one) => staysOnCard(one, catalog.accounts, mode));
    return [...new Set(hidden.map(({ accountId }) => accountId))].map((id) => ({
      id,
      name: catalog.names.get(id),
      rows: hidden
        .filter(({ accountId }) => accountId === id)
        .map((one) => describe(one, catalog, this.base(), mode)),
    }));
  });
  /** Solo se explican las marcas que salen esta semana. */
  protected readonly notes = computed(() => {
    const used = new Set(this.days().flatMap(({ rows }) => rows.map(({ mark }) => mark)));
    return (['fixed', 'planned', 'payment'] as const)
      .filter((mark) => used.has(mark))
      .map((mark) => MARKS[mark]);
  });
  protected readonly figures = computed((): Figure[] => {
    const { income = 0, expense = 0, net = 0 } = this.week()?.totals ?? {};
    const money = (amount: number) => formatMoney(amount, this.base());
    return [
      { label: TEXT.income, value: money(income), tone: 'income' },
      { label: TEXT.expenses, value: money(expense), tone: 'expense' },
      { label: TEXT.netForTheWeek, value: money(net), tone: net < 0 ? 'expense' : undefined },
      { label: TEXT.averageDailySpending, value: money(expense / 7) },
    ];
  });

  constructor() {
    this.transactions.onChange(() => this.data.reload());
    reloadWhileArriving(this.fixed, () => this.data.reload());
  }

  protected go(steps: 1 | -1): { date: string; view?: string } {
    return this.byMonth()
      ? { date: `${addMonths(this.month(), steps)}-01`, view: 'month' }
      : { date: addDays(this.start(), steps * 7) };
  }
}
