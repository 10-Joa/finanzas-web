import { Dialog } from '@angular/cdk/dialog';
import { Component, computed, inject, input, resource, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { monthToShow, timesIn, upcoming } from '../../core/recurring/upcoming';
import { loadCatalog } from '../../core/transactions/catalog';
import { Settle } from '../../core/transactions/settle';
import { Transactions } from '../../core/transactions/transactions';
import { ActiveWorkspace } from '../../core/workspace/active-workspace';
import { Today } from '../../core/workspace/today';
import { Api } from '../../shared/api/api';
import { deleteRule, listRules, updateRule } from '../../shared/api/functions';
import { RecurringRule } from '../../shared/api/models';
import {
  WEEKDAYS,
  addDays,
  addMonths,
  formatDate,
  inSentence,
  isDate,
  startOfWeek,
  weekdayName,
} from '../../shared/format/dates';
import { formatMoney } from '../../shared/format/money';
import { totals } from '../../shared/format/totals';
import { askToConfirm } from '../../shared/ui/confirm-dialog';
import { openForm } from '../../shared/ui/dialog-frame';
import { EmptyState } from '../../shared/ui/empty-state';
import { DisplayableError, ErrorMessage } from '../../shared/ui/error-message';
import { Figure, Figures } from '../../shared/ui/figures';
import { LoadState } from '../../shared/ui/load-state';
import { PageHeader } from '../../shared/ui/page-header';
import { PeriodNav } from '../../shared/ui/period-nav';
import { Toaster } from '../../shared/ui/toast';
import { RuleDialog, RuleDialogData } from './rule-dialog';
import { Value, texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    recurringExpensesAndIncome: 'Gastos e ingresos fijos',
    whatRepeatsEveryMonthInternet:
      'Lo que se repite cada mes o cada semana: internet, alquiler, mercado, sueldo…',
    newRecurringItem: '+ Nuevo fijo',
    youDontHaveAnyRecurring: 'Aún no tienes gastos ni ingresos fijos',
    createAnAccountFirst: 'Primero crea una cuenta',
    goToAccounts: 'Ir a Cuentas',
    confirmOne: 'Confirmar ',
    confirm: 'Confirmar',
    editOne: 'Editar ',
    edit: 'Editar',
    pauseOne: 'Pausar ',
    reactivateOne: 'Reactivar ',
    pause: 'Pausar',
    reactivate: 'Reactivar',
    deleteOne: 'Eliminar ',
    deleteIt: 'Eliminar',
    recurringExpenses: 'Gastos fijos',
    recurringIncome: 'Ingresos fijos',
    recurringIncomePerMonth: 'Ingresos fijos del mes',
    recurringExpensesPerMonth: 'Gastos fijos del mes',
    whatsLeftAfterRecurringItems: 'Te queda después de lo fijo',
    eachMonthForEverythingElse: 'Ese mes, para todo lo demás.',
    staysPending: 'queda pendiente',
    recordedAutomatically: 'se anota solo',
    paused: 'En pausa',
    done: 'Terminado',
    everyMonthOnDay: (dayOfMonth: Value) => `Cada día ${dayOfMonth}`,
    everyWeekOn: (day: Value) => `Cada semana, el ${day}`,
    timesIn: (times: Value, month: Value, total: Value) =>
      `${times === 1 ? '1 vez' : `${times} veces`} en ${month}: ${total}`,
    notIn: (month: Value) => `ninguna vez en ${month}`,
    next: (nextRun: Value, how: Value) => `Próximo: ${nextRun}, ${how}`,
    pausedItWontBeRecorded: 'En pausa: no se anotará hasta que lo reactives.',
    reactivatedFromThisMonth: 'Reactivado desde este mes.',
    deleteThisRecurringItem: '¿Eliminar este fijo?',
    wontBeRecordedAgainWhats: (name: Value) =>
      `«${name}» no se volverá a anotar. Lo que ya se anotó se conserva.`,
    deleted: 'Eliminado.',
    recordThemOnce:
      'Anótalos una vez y aparecerán solos en su día, cada mes o cada semana, sin volver a escribirlos.',
    needsAnAccount: 'Cada gasto o ingreso sale de una cuenta o entra en ella.',
  },
  en: {
    recurringExpensesAndIncome: 'Recurring transactions',
    whatRepeatsEveryMonthInternet:
      'What repeats every month or week: internet, rent, groceries, your paycheck…',
    newRecurringItem: '+ New recurring transaction',
    youDontHaveAnyRecurring: 'You don’t have any recurring transactions yet',
    createAnAccountFirst: 'Create an account first',
    goToAccounts: 'Go to Accounts',
    confirmOne: 'Confirm ',
    confirm: 'Confirm',
    editOne: 'Edit ',
    edit: 'Edit',
    pauseOne: 'Pause ',
    reactivateOne: 'Resume ',
    pause: 'Pause',
    reactivate: 'Resume',
    deleteOne: 'Delete ',
    deleteIt: 'Delete',
    recurringExpenses: 'Recurring expenses',
    recurringIncome: 'Recurring income',
    recurringIncomePerMonth: 'Recurring income this month',
    recurringExpensesPerMonth: 'Recurring expenses this month',
    whatsLeftAfterRecurringItems: 'Left after recurring transactions',
    eachMonthForEverythingElse: 'This month, for everything else.',
    staysPending: 'waits for you to confirm',
    recordedAutomatically: 'added automatically',
    paused: 'Paused',
    done: 'Done',
    everyMonthOnDay: (dayOfMonth: Value) => `Monthly on day ${dayOfMonth}`,
    everyWeekOn: (day: Value) => `Weekly on ${day}`,
    timesIn: (times: Value, month: Value, total: Value) =>
      `${times === 1 ? 'once' : `${times} times`} in ${month}: ${total}`,
    notIn: (month: Value) => `not in ${month}`,
    next: (nextRun: Value, how: Value) => `Next: ${nextRun}, ${how}`,
    pausedItWontBeRecorded: 'Paused. It won’t be added until you resume it.',
    reactivatedFromThisMonth: 'Resumed, starting this month.',
    deleteThisRecurringItem: 'Delete this recurring transaction?',
    wontBeRecordedAgainWhats: (name: Value) =>
      `“${name}” won’t be added again. Past transactions are kept.`,
    deleted: 'Deleted.',
    recordThemOnce: 'Add them once and they’ll show up on their day, every month or week.',
    needsAnAccount: 'Income and expenses need an account.',
  },
});

/** Los semanales primero, por su día; luego los mensuales. */
const order = ({ dayOfMonth, dayOfWeek }: RecurringRule): number =>
  dayOfWeek ? WEEKDAYS.indexOf(dayOfWeek) - WEEKDAYS.length : (dayOfMonth ?? 0);

/** Gastos e ingresos que se repiten cada mes o cada semana. El servidor los anota cuando llega su día. */
@Component({
  selector: 'app-recurring-page',
  imports: [EmptyState, ErrorMessage, Figures, LoadState, PageHeader, PeriodNav, RouterLink],
  template: `
    <app-page-header
      [heading]="t.recurringExpensesAndIncome"
      [subtitle]="t.whatRepeatsEveryMonthInternet"
    >
      @if (active.canEdit() && hasAccounts()) {
        <button type="button" class="btn btn-primary" (click)="open()">
          {{ t.newRecurringItem }}
        </button>
      }
    </app-page-header>
    <app-load-state [of]="data" />
    @if (data.hasValue()) {
      @if (rules().length === 0) {
        @if (hasAccounts()) {
          <app-empty-state [heading]="t.youDontHaveAnyRecurring" [description]="t.recordThemOnce" />
        } @else {
          <app-empty-state [heading]="t.createAnAccountFirst" [description]="t.needsAnAccount">
            <a class="btn btn-primary" routerLink="/accounts">{{ t.goToAccounts }}</a>
          </app-empty-state>
        }
      } @else {
        <div class="period">
          <h2>{{ monthName() }}</h2>
          <app-period-nav
            unit="month"
            [previous]="{ month: near(-1) }"
            [today]="{ month: thisMonth() }"
            [next]="{ month: near(1) }"
          />
        </div>
        <app-figures [items]="figures()" />
        <app-error-message [error]="error()" />
        <div class="groups">
          @for (group of groups(); track group.id) {
            <section class="card" [attr.aria-labelledby]="group.id">
              <h2 [id]="group.id">{{ group.heading }}</h2>
              <ul class="rows">
                @for (row of group.rows; track row.rule.id) {
                  <li>
                    <div>
                      <p class="name">
                        {{ row.rule.name }}
                        @if (row.state) {
                          <span class="tag">{{ row.state }}</span>
                        }
                      </p>
                      <p class="hint">{{ row.detail }}</p>
                      <p class="hint">{{ row.next }}</p>
                    </div>
                    <strong [class]="row.rule.type">{{ row.amount }}</strong>
                    @if (active.canEdit()) {
                      <div class="buttons">
                        @if (row.early; as early) {
                          <button
                            type="button"
                            class="btn"
                            [attr.aria-label]="t.confirmOne + early.title + ', ' + early.day"
                            [attr.aria-disabled]="settle.opening() || null"
                            (click)="settle.open(early)"
                          >
                            {{ t.confirm }}
                          </button>
                        }
                        <button
                          type="button"
                          class="btn"
                          [attr.aria-label]="t.editOne + row.rule.name"
                          (click)="open(row.rule)"
                        >
                          {{ t.edit }}
                        </button>
                        <button
                          type="button"
                          class="btn"
                          [attr.aria-label]="
                            (row.rule.active ? t.pauseOne : t.reactivateOne) + row.rule.name
                          "
                          [attr.aria-disabled]="busy() || null"
                          (click)="toggle(row.rule)"
                        >
                          {{ row.rule.active ? t.pause : t.reactivate }}
                        </button>
                        <button
                          type="button"
                          class="btn btn-danger"
                          [attr.aria-label]="t.deleteOne + row.rule.name"
                          (click)="remove(row.rule)"
                        >
                          {{ t.deleteIt }}
                        </button>
                      </div>
                    }
                  </li>
                }
              </ul>
            </section>
          }
        </div>
      }
    }
  `,
  styles: `
    .period {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-2);
      margin-block-end: var(--space-3);

      h2 {
        margin: 0;
      }
    }
    .groups {
      display: grid;
      align-items: start;
      gap: var(--space-4);
      margin-block-start: var(--space-4);

      > * {
        min-inline-size: 0;
      }

      @media (width >= 1024px) {
        grid-template-columns: repeat(auto-fit, minmax(26rem, 1fr));
      }
    }
    h2 {
      margin-block-end: var(--space-2);
    }
    .name {
      font-weight: 600;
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
    .buttons {
      display: flex;
      flex: 1 0 100%;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: var(--space-2);

      .btn {
        padding-inline: var(--space-3);
        font-size: var(--text-sm);
      }
    }
    /* Al lado del monto solo si la tarjeta es ancha: con dos columnas dejaría el texto apretado */
    section {
      container-type: inline-size;
    }
    @container (width >= 44rem) {
      .buttons {
        flex: none;
      }
    }
  `,
})
export class RecurringPage {
  protected readonly t = TEXT;
  private readonly api = inject(Api);
  private readonly date = inject(Today).date;
  private readonly dialog = inject(Dialog);
  private readonly toaster = inject(Toaster);
  private readonly transactions = inject(Transactions);
  protected readonly active = inject(ActiveWorkspace);
  protected readonly settle = inject(Settle);
  /** De la dirección: `?month=2027-01`. */
  readonly month = input<string>();
  protected readonly busy = signal(false);
  protected readonly error = signal<DisplayableError | null>(null);

  protected readonly data = resource({
    params: () => this.active.id() ?? undefined,
    loader: async () => {
      const [catalog, rules] = await Promise.all([
        loadCatalog(this.api, this.active),
        firstValueFrom(this.api.invoke(listRules)),
      ]);
      return { catalog, rules };
    },
  });
  protected readonly rules = computed(() => (this.data.hasValue() ? this.data.value().rules : []));
  protected readonly hasAccounts = computed(
    () =>
      this.data.hasValue() && this.data.value().catalog.accounts.some(({ archived }) => !archived),
  );
  private readonly base = computed(() => this.active.workspace()?.baseCurrency ?? '');

  protected readonly thisMonth = computed(() => this.date().slice(0, 7));
  private readonly shown = computed(() => {
    const wanted = this.month();
    return isDate(wanted, 'month') ? wanted : monthToShow(this.rules(), this.date());
  });
  protected readonly monthName = computed(() => formatDate(this.shown(), 'month'));
  protected readonly near = (months: number) => addMonths(this.shown(), months);

  protected readonly groups = computed(() =>
    [
      { id: 'expenses', heading: TEXT.recurringExpenses, type: 'EXPENSE' },
      { id: 'incomes', heading: TEXT.recurringIncome, type: 'INCOME' },
    ]
      .map(({ type, ...group }) => ({
        ...group,
        rows: this.rules()
          .filter((rule) => rule.type === type)
          .sort((a, b) => order(a) - order(b) || a.name.localeCompare(b.name, 'es'))
          .map((rule) => this.describe(rule)),
      }))
      .filter(({ rows }) => rows.length > 0),
  );

  /** Lo que está en pausa o terminó no cuenta. Cada uno, las veces que cae en el mes que se ve. */
  protected readonly figures = computed((): Figure[] => {
    const sum = (type: RecurringRule['type']) =>
      totals(
        this.rules()
          .filter((rule) => rule.type === type && rule.nextRun)
          .map((rule) => ({
            amount: Math.round(rule.amount * timesIn(rule, this.shown()) * 100) / 100,
            currency: this.currencyOf(rule),
          })),
        this.base(),
      );
    const [income, expense] = [sum('INCOME'), sum('EXPENSE')];
    const money = (amount: number) => formatMoney(amount, this.base());
    const left = Math.round((income.total - expense.total) * 100) / 100;
    return [
      {
        label: TEXT.recurringIncomePerMonth,
        value: money(income.total),
        tone: 'income',
        detail: income.others || undefined,
      },
      {
        label: TEXT.recurringExpensesPerMonth,
        value: money(expense.total),
        tone: 'expense',
        detail: expense.others || undefined,
      },
      // Con varias monedas la resta engañaría
      ...(income.others || expense.others
        ? []
        : [
            {
              label: TEXT.whatsLeftAfterRecurringItems,
              value: money(left),
              tone: left < 0 ? ('expense' as const) : undefined,
              note: TEXT.eachMonthForEverythingElse,
            },
          ]),
    ];
  });

  constructor() {
    this.transactions.onChange(() => this.data.reload());
  }

  private currencyOf({ accountId }: RecurringRule): string {
    const accounts = this.data.hasValue() ? this.data.value().catalog.accounts : [];
    return accounts.find(({ id }) => id === accountId)?.currency ?? this.base();
  }

  private describe(rule: RecurringRule) {
    const catalog = this.data.hasValue() ? this.data.value().catalog : undefined;
    const currency = this.currencyOf(rule);
    const category = catalog?.categories.find(({ id }) => id === rule.categoryId)?.name;
    const how = rule.isEstimated ? TEXT.staysPending : TEXT.recordedAutomatically;
    const today = this.date();
    const { dayOfWeek } = rule;
    const money = (amount: number, signed = false) =>
      formatMoney(rule.type === 'EXPENSE' && signed ? -amount : amount, currency, {
        signed,
        symbol: currency !== this.base(),
      });
    const times = timesIn(rule, this.shown());
    const month = inSentence(this.monthName());
    // Solo el de este mes, o esta semana: justo después de marcarlo, el siguiente invitaría a marcarlo otra vez
    const soon = dayOfWeek
      ? !!rule.nextRun && rule.nextRun < addDays(startOfWeek(today, 'MONDAY'), 7)
      : rule.nextRun?.slice(0, 7) === today.slice(0, 7);
    const early =
      catalog && rule.nextRun && soon
        ? upcoming([rule], { to: rule.nextRun, today }, catalog, this.base())[0]
        : undefined;
    return {
      rule,
      early: early?.arriving ? undefined : early,
      state: !rule.active ? TEXT.paused : !rule.nextRun ? TEXT.done : null,
      detail: [
        dayOfWeek
          ? TEXT.everyWeekOn(inSentence(weekdayName(dayOfWeek)))
          : TEXT.everyMonthOnDay(rule.dayOfMonth ?? ''),
        catalog?.names.get(rule.accountId),
        category,
        dayOfWeek &&
          rule.nextRun &&
          (times ? TEXT.timesIn(times, month, money(rule.amount * times)) : TEXT.notIn(month)),
      ]
        .filter(Boolean)
        .join(' · '),
      next: rule.nextRun ? TEXT.next(formatDate(rule.nextRun, 'short'), how) : '',
      amount: money(rule.amount, true),
    };
  }

  protected open(rule?: RecurringRule): void {
    if (this.data.hasValue()) {
      const data: RuleDialogData = { ...this.data.value(), rule };
      openForm(this.dialog, RuleDialog, data);
    }
  }

  protected async toggle(rule: RecurringRule): Promise<void> {
    if (this.busy()) {
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    try {
      // Reemplaza el registro entero: lo que no se envía se pierde
      const { type, name, amount, accountId, categoryId, isEstimated } = rule;
      const { dayOfMonth, dayOfWeek, startDate, endDate, active } = rule;
      const body = {
        ...{ type, name, amount, accountId, categoryId, isEstimated },
        ...{ dayOfMonth, dayOfWeek, startDate, endDate, active: !active },
      };
      await firstValueFrom(this.api.invoke(updateRule, { ruleId: rule.id, body }));
      this.toaster.show(active ? TEXT.pausedItWontBeRecorded : TEXT.reactivatedFromThisMonth);
      this.transactions.notify();
    } catch (error) {
      this.error.set(error as Error);
    } finally {
      this.busy.set(false);
    }
  }

  protected remove({ id, name }: RecurringRule): void {
    askToConfirm(this.dialog, {
      heading: TEXT.deleteThisRecurringItem,
      message: TEXT.wontBeRecordedAgainWhats(name),
      action: TEXT.deleteIt,
      run: async () => {
        await firstValueFrom(this.api.invoke(deleteRule, { ruleId: id }));
        this.toaster.show(TEXT.deleted);
        this.transactions.notify();
      },
    });
  }
}
