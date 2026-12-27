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
import { Api } from '../../shared/api/api';
import {
  accountBalances,
  byCategoryReport,
  listContributions,
  listGoals,
  listPlans,
  listRates,
  listRules,
  listTransactions,
  monthlyReport,
} from '../../shared/api/functions';
import {
  BusinessDatePipe,
  addMonths,
  formatDate,
  isDate,
  monthRange,
  todayIn,
} from '../../shared/format/dates';
import { MoneyPipe, formatMoney } from '../../shared/format/money';
import { EmptyState } from '../../shared/ui/empty-state';
import { Figure, Figures } from '../../shared/ui/figures';
import { LoadState } from '../../shared/ui/load-state';
import { PageHeader } from '../../shared/ui/page-header';
import { PeriodNav } from '../../shared/ui/period-nav';
import { leftOver } from './left-over';
import { topCategories } from './top-categories';

const LATEST = 10;

/** Un mes: totales, en qué se gastó, saldos de hoy, últimos movimientos y pendientes. */
@Component({
  selector: 'app-summary-page',
  imports: [
    BusinessDatePipe,
    EmptyState,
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
          unit="mes"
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
      @if (cardNote()) {
        <p class="hint note">
          Las compras con tarjeta no están aquí: serán un egreso cuando pagues la tarjeta. Las ves
          en Cuentas, dentro de la tarjeta.
        </p>
      }
      <div class="columns">
        @if (accounts().money.length + pending().length + fixed().length + due().length > 0) {
          <div class="side">
            @if (accounts().money.length > 0) {
              <section class="card" aria-labelledby="balances">
                <h2 id="balances">Saldo por cuenta</h2>
                @if (!isCurrent()) {
                  <p class="hint">Lo que hay hoy, no al final de ese mes.</p>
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
            @if (pending().length > 0) {
              <section class="card" aria-labelledby="pending">
                <h2 id="pending">Pendientes</h2>
                <p class="hint">Aún no cambian tus saldos.</p>
                <app-transaction-list [items]="pending()" [catalog]="all.catalog" />
              </section>
            }
            @if (fixed().length > 0) {
              <section class="card" aria-labelledby="fixed">
                <h2 id="fixed">Fijos que vienen</h2>
                <p class="hint">Aún no cambian tus saldos.</p>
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
                          <span class="tag">Se anota en un minuto</span>
                        }
                      </div>
                      <strong [class]="row.tone">{{ row.amount }}</strong>
                    </li>
                  }
                </ul>
                <a class="link" routerLink="/recurring">Ver todos los fijos</a>
              </section>
            }
            @if (due().length > 0) {
              <section class="card" aria-labelledby="due">
                <h2 id="due">Cuotas por pagar</h2>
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
                          Cuota {{ one.installment.number }} de {{ one.plan.installmentsCount }} ·
                          {{ one.overdue ? 'venció el' : 'vence el' }}
                          {{ one.installment.dueDate | businessDate }}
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
          @if (top().rows.length > 0) {
            <section class="card" aria-labelledby="categories">
              <h2 id="categories">Gastos por categoría</h2>
              <p class="hint">La barra más larga es en lo que más gastaste.</p>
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
                <p class="hint">Y {{ top().others }} más, por {{ top().rest | money: base() }}.</p>
              }
            </section>
          }
          @if (all.latest.length > 0) {
            <section class="card" aria-labelledby="latest">
              <h2 id="latest">Últimos movimientos</h2>
              <app-transaction-list [items]="all.latest" [catalog]="all.catalog" />
              <a class="link" routerLink="/week" [queryParams]="weekParams()">Ver por semanas</a>
            </section>
          } @else {
            <app-empty-state
              [heading]="'Sin movimientos en ' + monthName().toLowerCase()"
              description="Anota un gasto, un ingreso o una transferencia y aparecerá aquí."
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
  private readonly api = inject(Api);
  private readonly active = inject(ActiveWorkspace);
  private readonly router = inject(Router);
  /** De la dirección: `?month=2026-11`. */
  readonly month = input<string>();

  protected readonly base = computed(() => this.active.workspace()?.baseCurrency ?? '');
  private readonly thisMonth = computed(() =>
    todayIn(this.active.workspace()?.timezone ?? 'UTC').slice(0, 7),
  );
  private readonly shown = computed(() => {
    const wanted = this.month();
    return isDate(wanted, 'month') ? wanted : this.thisMonth();
  });
  protected readonly isCurrent = computed(() => this.shown() === this.thisMonth());
  protected readonly monthName = computed(() => formatDate(this.shown(), 'month'));
  protected readonly subtitle = computed(() =>
    ['Resumen', this.active.workspace()?.name].filter(Boolean).join(' · '),
  );
  protected readonly near = (months: number) => addMonths(this.shown(), months);
  protected readonly weekParams = computed(() =>
    this.isCurrent() ? {} : { date: `${this.shown()}-01`, view: 'month' },
  );

  protected readonly data = resource({
    params: () => {
      const id = this.active.id();
      return id ? { id, month: this.shown(), current: this.isCurrent() } : undefined;
    },
    loader: async ({ params: { month, current } }) => {
      const range = monthRange(month);
      const [catalog, balances, totals, categories, latest, pending, rules, plans, savings] =
        await Promise.all([
          loadNames(this.api, this.active),
          firstValueFrom(this.api.invoke(accountBalances)),
          firstValueFrom(this.api.invoke(monthlyReport, range)),
          firstValueFrom(this.api.invoke(byCategoryReport, range)),
          firstValueFrom(
            this.api.invoke(listTransactions, { ...range, status: 'POSTED', limit: 100 }),
          ),
          // En el mes en curso salen todos: también lo atrasado y lo que vence después
          firstValueFrom(
            this.api.invoke(listTransactions, {
              ...(current ? {} : range),
              status: 'PLANNED',
              limit: 200,
            }),
          ),
          firstValueFrom(this.api.invoke(listRules)),
          this.active.hasModule('INSTALLMENTS') ? firstValueFrom(this.api.invoke(listPlans)) : [],
          this.active.hasModule('SAVINGS') ? this.savings(month) : undefined,
        ]);
      return {
        catalog,
        balances,
        month: totals.months.at(0),
        categories: categories.rows,
        // Se piden de más: las compras con tarjeta se ven en la tarjeta, y sin ellas quedarían pocos
        latest: latest.items
          .filter(
            (one) =>
              !staysOnCard(one, catalog.accounts, this.active.workspace()?.cardAccountingMode),
          )
          .slice(0, LATEST),
        pending: pending.items,
        rules,
        plans,
        savings,
      };
    },
  });
  /** Primero lo que vence antes; el servidor los da al revés. */
  protected readonly pending = computed(() =>
    this.data.hasValue()
      ? this.data.value().pending.toSorted((a, b) => a.date.localeCompare(b.date))
      : [],
  );
  /** Los fijos de ese mes que el servidor aún no anotó. */
  protected readonly fixed = computed(() => {
    if (!this.data.hasValue()) {
      return [];
    }
    const { rules, catalog } = this.data.value();
    const { from, to } = monthRange(this.shown());
    const today = todayIn(this.active.workspace()?.timezone ?? 'UTC');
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
    if (!this.data.hasValue()) {
      return [];
    }
    const { plans, catalog } = this.data.value();
    const { from, to } = monthRange(this.shown());
    const today = todayIn(this.active.workspace()?.timezone ?? 'UTC');
    return dueUntil(plans, { from: this.isCurrent() ? undefined : from, to, today }).map((due) => ({
      ...due,
      currency:
        catalog.accounts.find(({ id }) => id === due.plan.cardAccountId)?.currency ?? this.base(),
    }));
  });
  protected readonly accounts = computed(() =>
    this.data.hasValue()
      ? overview(this.data.value().catalog.accounts, this.data.value().balances)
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
    topCategories(this.data.hasValue() ? this.data.value().categories : []),
  );
  protected readonly figures = computed((): Figure[] => {
    const month = this.data.hasValue() ? this.data.value().month : undefined;
    const { income = 0, expense = 0, net = 0, savingsRate } = month ?? {};
    const money = (amount: number) => formatMoney(amount, this.base());
    const { total, money: own, cards, excluded } = this.accounts();
    // Lo que hay es de hoy: solo se compara con lo gastado en el mes en curso
    const share = this.isCurrent() ? leftOver(total, expense) : undefined;
    const left: Figure = {
      label: 'Te queda en total',
      tone: total < 0 ? 'expense' : 'income',
      ...(share
        ? {
            value: `${share.left.toFixed(1)} %`,
            bar: {
              filled: share.spent,
              level: share.level,
              label: `Gastaste ${money(expense)}${share.had > 0 ? ` de ${money(share.had)}` : ''} (${share.spent.toFixed(1)} %)`,
            },
            detail: money(total),
          }
        : { value: money(total) }),
      note:
        excluded.length > 0
          ? 'Hoy. Falta sumar cuentas en otra moneda.'
          : `Hoy, sumando todas tus cuentas${cards.length > 0 ? ', sin las tarjetas' : ''}.`,
    };
    return [
      { label: 'Ingresos', value: money(income), tone: 'income' },
      { label: 'Egresos', value: money(expense), tone: 'expense' },
      {
        label: 'Balance del mes',
        value: money(net),
        tone: net < 0 ? 'expense' : undefined,
        note:
          net < 0
            ? 'Gastaste más de lo que ingresó.'
            : savingsRate === undefined
              ? undefined
              : `Es el ${(savingsRate * 100).toFixed(1)} % de lo que ingresó.`,
      },
      ...(own.length > 0 ? [left] : []),
      ...this.savedFigure(),
    ];
  });

  /** Lo aportado a las metas ese mes. Sin metas no se muestra. */
  private async savings(month: string) {
    const [goals, rates] = await Promise.all([
      firstValueFrom(this.api.invoke(listGoals)),
      firstValueFrom(this.api.invoke(listRates)),
    ]);
    if (goals.length === 0) {
      return undefined;
    }
    const all = await Promise.all(
      goals.map(async ({ id, currency }) => ({
        currency,
        contributions: await firstValueFrom(this.api.invoke(listContributions, { goalId: id })),
      })),
    );
    return savedInAll(all, month, rates, this.base());
  }

  private savedFigure(): Figure[] {
    const saved = this.data.hasValue() ? this.data.value().savings : undefined;
    if (!saved) {
      return [];
    }
    const { amount, missing } = saved;
    return [
      {
        label: this.isCurrent() ? 'Ahorrado este mes' : 'Ahorrado ese mes',
        value: formatMoney(amount, this.base()),
        tone: amount < 0 ? 'expense' : 'income',
        note:
          missing.length > 0
            ? `Falta sumar ${missing.join(' y ')}: no hay tipo de cambio.`
            : amount < 0
              ? 'Retiraste de tus metas más de lo que pusiste.'
              : 'En tus metas. No es un gasto: sigue siendo tu dinero.',
        action: { label: 'Ver metas', run: () => void this.router.navigate(['/goals']) },
      },
    ];
  }

  constructor() {
    inject(Transactions).onChange(() => this.data.reload());
    reloadWhileArriving(this.fixed, () => this.data.reload());
  }
}
