import { Dialog } from '@angular/cdk/dialog';
import { Component, computed, inject, input, resource, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiError, displayable } from '../../core/http/api-error';
import { categoryChoices } from '../../core/transactions/categories';
import { Transactions } from '../../core/transactions/transactions';
import { ActiveWorkspace } from '../../core/workspace/active-workspace';
import { Api } from '../../shared/api/api';
import {
  byCategoryReport,
  cardPurchasesByCategory,
  deleteBudget,
  listBudgets,
  listCategories,
  upsertBudget,
} from '../../shared/api/functions';
import { Budget } from '../../shared/api/models';
import {
  addMonths,
  formatDate,
  inSentence,
  isDate,
  monthName,
  monthRange,
  todayIn,
} from '../../shared/format/dates';
import { MoneyPipe, formatMoney } from '../../shared/format/money';
import { FORM_DIALOG } from '../../shared/ui/dialog-frame';
import { EmptyState } from '../../shared/ui/empty-state';
import { DisplayableError, ErrorMessage } from '../../shared/ui/error-message';
import { Figure, Figures } from '../../shared/ui/figures';
import { LoadState } from '../../shared/ui/load-state';
import { PageHeader } from '../../shared/ui/page-header';
import { PeriodNav } from '../../shared/ui/period-nav';
import { ProgressBar } from '../../shared/ui/progress-bar';
import { Toaster } from '../../shared/ui/toast';
import { BudgetLine, budgetLines, missingFrom, spentBy, totalOf, withoutLimit } from './budget';
import { BudgetDialog, BudgetDialogData } from './budget-dialog';
import { Value, texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    budgets: 'Presupuestos',
    newLimit: '+ Nuevo límite',
    eachPurchaseCountsOnThe:
      'Cada compra cuenta el día que la haces, también con tarjeta. Un límite incluye las subcategorías.',
    limits: 'Límites',
    of: (limitAmount: Value) => `de ${limitAmount}`,
    alreadyCountedWithinItsCategory: '· Ya cuenta dentro de su categoría',
    changeTheLimitFor: 'Cambiar el límite de ',
    switch: 'Cambiar',
    removeTheLimitFor: 'Quitar el límite de ',
    remove: 'Quitar',
    thereAreNoLimitsFor: 'Aún no hay límites para este mes',
    tapNewLimitAndChoose:
      'Toca «+ Nuevo límite» y elige cuánto quieres gastar en una categoría, como Comida. Si aún no la tienes, la creas ahí mismo.',
    whenSomeoneSetsALimit:
      'Cuando alguien ponga un límite a una categoría, aquí se verá cuánto queda.',
    oneMoment: 'Un momento…',
    copyTheOnesFrom: 'Copiar los de ',
    expensesWithoutALimit: 'Gastos sin límite',
    setALimitFor: 'Poner límite a ',
    setLimit: 'Poner límite',
    inYouHad: (previousName: Value, many: Value, part: Value, part2: Value) =>
      `En ${previousName} tenías ${many} ${part}${part2}`,
    limit: 'límite',
    limitMany: 'límites',
    more: ' más',
    limitForTheMonth: 'Límite del mes',
    spent: 'Gastado',
    inCategoriesWithALimit: 'En las categorías con límite.',
    youWentOverBy: 'Te pasaste por',
    youHaveLeft: 'Te queda',
    todayIsTheLastDay: 'Hoy es el último día del mes.',
    forDaysCountingToday: (days: Value) => `Para ${days} días, contando hoy.`,
    overBy: (left: Value) => `Te pasaste por ${left}`,
    youDontWantToSpend: 'No quieres gastar aquí, y vas bien',
    youreRightAtTheLimit: 'Llegaste justo al límite',
    left: (left: Value) => `Quedan ${left}`,
    youreAlmostThere: (text: Value) => `${text}: ya casi llegas`,
    noExpenses: (text: Value) => `${text}, sin gastos`,
    youRemovedTheLimitFor: (name: Value) => `Quitaste el límite de ${name}.`,
    undo: 'Deshacer',
    limitCopied: 'Límite copiado.',
    limitsCopied: 'Límites copiados.',
  },
  en: {
    budgets: 'Budgets',
    newLimit: '+ New limit',
    eachPurchaseCountsOnThe:
      'Purchases count on the day you make them, including card purchases. A limit includes its subcategories.',
    limits: 'Limits',
    of: (limitAmount: Value) => `of ${limitAmount}`,
    alreadyCountedWithinItsCategory: '· Already included in its category',
    changeTheLimitFor: 'Change the limit for ',
    switch: 'Change',
    removeTheLimitFor: 'Remove the limit for ',
    remove: 'Remove',
    thereAreNoLimitsFor: 'No limits for this month yet',
    tapNewLimitAndChoose:
      'Tap “+ New limit” and choose how much you want to spend on a category, like Food. If it doesn’t exist yet, you can create it right there.',
    whenSomeoneSetsALimit: 'When someone sets a limit, you’ll see how much is left here.',
    oneMoment: 'One moment…',
    copyTheOnesFrom: 'Copy limits from ',
    expensesWithoutALimit: 'Spending without a limit',
    setALimitFor: 'Set limit for ',
    setLimit: 'Set limit',
    inYouHad: (previousName: Value, many: Value, part: Value, part2: Value) =>
      `In ${previousName} you had ${many}${part2} ${part}`,
    limit: 'limit',
    limitMany: 'limits',
    more: ' more',
    limitForTheMonth: 'Monthly limit',
    spent: 'Spent',
    inCategoriesWithALimit: 'In categories with a limit.',
    youWentOverBy: 'Over by',
    youHaveLeft: 'Left to spend',
    todayIsTheLastDay: 'Today’s the last day of the month.',
    forDaysCountingToday: (days: Value) => `For ${days} days, including today.`,
    overBy: (left: Value) => `${left} over`,
    youDontWantToSpend: 'You don’t want to spend here, and you haven’t',
    youreRightAtTheLimit: 'You’ve hit your limit',
    left: (left: Value) => `${left} left`,
    youreAlmostThere: (text: Value) => `${text}: you’re close to your limit`,
    noExpenses: (text: Value) => `${text}, nothing spent`,
    youRemovedTheLimitFor: (name: Value) => `You removed the limit for ${name}.`,
    undo: 'Undo',
    limitCopied: 'Limit copied.',
    limitsCopied: 'Limits copied.',
  },
});

/** Cuánto se quiere gastar en cada categoría este mes, y cuánto se lleva. El mes va en la dirección. */
@Component({
  selector: 'app-budgets-page',
  imports: [
    EmptyState,
    ErrorMessage,
    Figures,
    LoadState,
    MoneyPipe,
    PageHeader,
    PeriodNav,
    ProgressBar,
  ],
  template: `
    <app-page-header [heading]="t.budgets" [subtitle]="subtitle()">
      <div class="tools">
        <app-period-nav
          unit="month"
          [previous]="{ month: near(-1) }"
          [today]="{}"
          [next]="{ month: near(1) }"
        />
        @if (active.canEdit() && data.hasValue()) {
          <button type="button" class="btn btn-primary" (click)="edit({})">{{ t.newLimit }}</button>
        }
      </div>
    </app-page-header>
    <app-error-message [error]="error()" />
    <app-load-state [of]="data" />
    @if (data.hasValue()) {
      @if (lines().length > 0) {
        <app-figures [items]="figures()" />
        <p class="hint criterion">
          {{ t.eachPurchaseCountsOnThe }}
        </p>
        <ul class="card rows" [attr.aria-label]="t.limits">
          @for (line of lines(); track line.budget.id) {
            <li>
              <div>
                <div class="line">
                  <h2>{{ line.name }}</h2>
                  <p>
                    <strong>{{ line.spent | money: base() }}</strong>
                    {{ t.of(line.budget.limitAmount | money: base()) }}
                  </p>
                </div>
                <app-progress-bar [percent]="line.percent" />
                <p class="hint">
                  <span [class]="line.level">{{ says(line) }}</span>
                  @if (line.inside) {
                    {{ t.alreadyCountedWithinItsCategory }}
                  }
                </p>
              </div>
              @if (active.canEdit()) {
                <div class="buttons">
                  <button
                    type="button"
                    class="btn"
                    [attr.aria-label]="t.changeTheLimitFor + line.name"
                    (click)="edit({ original: { budget: line.budget, name: line.name } })"
                  >
                    {{ t.switch }}
                  </button>
                  <button
                    type="button"
                    class="btn"
                    [attr.aria-label]="t.removeTheLimitFor + line.name"
                    [attr.aria-disabled]="busy() || null"
                    (click)="remove(line)"
                  >
                    {{ t.remove }}
                  </button>
                </div>
              }
            </li>
          }
        </ul>
      } @else {
        <app-empty-state
          [heading]="t.thereAreNoLimitsFor"
          [description]="active.canEdit() ? t.tapNewLimitAndChoose : t.whenSomeoneSetsALimit"
        />
      }
      @if (active.canEdit() && missing().length > 0) {
        <section class="card" aria-labelledby="copy">
          <h2 id="copy">{{ copyTitle() }}</h2>
          <p class="hint">{{ missingNames() }}</p>
          <button type="button" class="btn" [attr.aria-disabled]="busy() || null" (click)="copy()">
            {{ busy() ? t.oneMoment : t.copyTheOnesFrom + previousName() }}
          </button>
        </section>
      }
      @if (others().length > 0) {
        <section class="card" aria-labelledby="others">
          <h2 id="others">{{ t.expensesWithoutALimit }}</h2>
          <ul class="rows">
            @for (one of others(); track one.id) {
              <li>
                <span>{{ one.name }}</span>
                <strong>{{ one.amount | money: base() }}</strong>
                @if (active.canEdit() && !one.archived) {
                  <button
                    type="button"
                    class="btn"
                    [attr.aria-label]="t.setALimitFor + one.name"
                    (click)="edit({ categoryId: one.id })"
                  >
                    {{ t.setLimit }}
                  </button>
                }
              </li>
            }
          </ul>
        </section>
      }
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--space-4);
    }
    app-load-state:not(:has(p, button)),
    app-error-message:empty {
      display: none;
    }
    app-page-header {
      margin: 0;
    }
    .tools,
    .buttons {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
    }
    .criterion {
      margin-block-start: calc(-1 * var(--space-2));
    }
    .rows.card {
      padding-block: 0;

      li:first-child {
        border: 0;
      }
      li {
        gap: var(--space-2) var(--space-6);
        padding-block: var(--space-3);
      }
      li > :first-child {
        flex: 1 1 16rem;
      }
    }
    .line {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      justify-content: space-between;
      gap: 0 var(--space-3);

      p {
        font-variant-numeric: tabular-nums;
      }
    }
    .near {
      color: var(--color-ongoing);
      font-weight: 600;
    }
    .over {
      color: var(--color-expense);
      font-weight: 600;
    }
    strong {
      font-variant-numeric: tabular-nums;
    }
    #others {
      margin-block-end: var(--space-2);
    }
    section .btn {
      margin-block-start: var(--space-2);
    }
    li .btn {
      margin: 0;
    }
  `,
})
export class BudgetsPage {
  protected readonly t = TEXT;
  private readonly api = inject(Api);
  private readonly dialog = inject(Dialog);
  private readonly toaster = inject(Toaster);
  protected readonly active = inject(ActiveWorkspace);
  /** De la dirección: `?month=2026-12`. */
  readonly month = input<string>();

  protected readonly base = computed(() => this.active.workspace()?.baseCurrency ?? '');
  private readonly today = computed(() => todayIn(this.active.workspace()?.timezone ?? 'UTC'));
  /** La puede escribir cualquiera: si no es un mes, el actual. */
  private readonly period = computed(() => {
    const month = this.month();
    return isDate(month, 'month') ? month : this.today().slice(0, 7);
  });
  protected readonly near = (months: number) => addMonths(this.period(), months);
  protected readonly previousName = computed(() => inSentence(monthName(this.near(-1))));
  protected readonly subtitle = computed(() =>
    [formatDate(this.period(), 'month'), this.active.workspace()?.name].filter(Boolean).join(' · '),
  );

  protected readonly busy = signal(false);
  protected readonly error = signal<DisplayableError | null>(null);

  protected readonly data = resource({
    params: () => {
      const id = this.active.id();
      return id ? { id, month: this.period() } : undefined;
    },
    loader: async ({ params: { month } }) => {
      const range = monthRange(month);
      const onPayment = this.active.workspace()?.cardAccountingMode === 'ON_PAYMENT';
      const [budgets, before, categories, ...reports] = await Promise.all([
        firstValueFrom(this.api.invoke(listBudgets, { month })),
        firstValueFrom(this.api.invoke(listBudgets, { month: addMonths(month, -1) })),
        firstValueFrom(this.api.invoke(listCategories)),
        firstValueFrom(this.api.invoke(byCategoryReport, range)),
        // Con «al comprar» ya vienen en el otro: sumarlas las contaría dos veces
        ...(onPayment ? [firstValueFrom(this.api.invoke(cardPurchasesByCategory, range))] : []),
      ]);
      return { budgets, before, categories, spent: spentBy(...reports) };
    },
  });
  private readonly all = computed(() => (this.data.hasValue() ? this.data.value() : undefined));
  protected readonly lines = computed(() => {
    const all = this.all();
    return all ? budgetLines(all.budgets, all.categories, all.spent) : [];
  });
  protected readonly others = computed(() => {
    const all = this.all();
    return all ? withoutLimit(all.budgets, all.categories, all.spent) : [];
  });
  protected readonly missing = computed(() => {
    const all = this.all();
    return all ? missingFrom(all.before, all.budgets, all.categories) : [];
  });
  protected readonly copyTitle = computed(() => {
    const some = this.lines().length > 0;
    const many = this.missing().length;
    return TEXT.inYouHad(
      this.previousName(),
      many,
      many === 1 ? TEXT.limit : TEXT.limitMany,
      some ? TEXT.more : '',
    );
  });
  protected readonly missingNames = computed(() =>
    budgetLines(this.missing(), this.all()?.categories ?? [], new Map())
      .map(({ name, budget }) => `${name} ${this.money(budget.limitAmount)}`)
      .join(' · '),
  );
  private readonly expense = computed(() =>
    categoryChoices(this.all()?.categories ?? [], 'EXPENSE'),
  );
  protected readonly choices = computed(() =>
    this.expense().filter(
      ({ id }) => !this.all()?.budgets.some(({ categoryId }) => categoryId === id),
    ),
  );
  protected readonly figures = computed((): Figure[] => {
    const { limit, spent, left } = totalOf(this.lines());
    return [
      { label: TEXT.limitForTheMonth, value: this.money(limit) },
      { label: TEXT.spent, value: this.money(spent), note: TEXT.inCategoriesWithALimit },
      {
        label: left < 0 ? TEXT.youWentOverBy : TEXT.youHaveLeft,
        value: this.money(Math.abs(left)),
        tone: left < 0 ? 'expense' : 'income',
        note: this.daysLeft(),
      },
    ];
  });

  constructor() {
    inject(Transactions).onChange(() => this.data.reload());
  }

  private money(amount: number): string {
    return formatMoney(amount, this.base());
  }

  private daysLeft(): string | undefined {
    if (this.period() !== this.today().slice(0, 7)) {
      return undefined;
    }
    const days = Number(monthRange(this.period()).to.slice(8)) - Number(this.today().slice(8)) + 1;
    return days === 1 ? TEXT.todayIsTheLastDay : TEXT.forDaysCountingToday(days);
  }

  protected says({ level, left, budget, spent }: BudgetLine): string {
    if (level === 'over') {
      return TEXT.overBy(this.money(-left));
    }
    if (budget.limitAmount === 0) {
      return TEXT.youDontWantToSpend;
    }
    if (left === 0) {
      return TEXT.youreRightAtTheLimit;
    }
    const text = TEXT.left(this.money(left));
    return level === 'near'
      ? TEXT.youreAlmostThere(text)
      : spent === 0
        ? TEXT.noExpenses(text)
        : text;
  }

  protected edit(what: Pick<BudgetDialogData, 'categoryId' | 'original'>): void {
    const data: BudgetDialogData = {
      ...{ month: this.period(), currency: this.base(), choices: this.choices() },
      categories: this.all()?.categories ?? [],
      ...what,
    };
    this.dialog
      .open(BudgetDialog, {
        ...FORM_DIALOG,
        autoFocus:
          what.categoryId || what.original || data.choices.length === 0 ? 'input' : 'select',
        data,
      })
      // También sin guardar: pudo crear la categoría y fallar el límite
      .closed.subscribe(() => this.data.reload());
  }

  /** Sin preguntar: se deshace volviendo a poner el mismo. */
  protected async remove({ budget, name }: BudgetLine): Promise<void> {
    await this.run(async () => {
      await firstValueFrom(this.api.invoke(deleteBudget, { budgetId: budget.id }));
      this.toaster.show(TEXT.youRemovedTheLimitFor(name), {
        label: TEXT.undo,
        run: () => void this.run(() => this.put(budget, budget.month)),
      });
    });
  }

  protected async copy(): Promise<void> {
    const [month, missing] = [this.period(), this.missing()];
    await this.run(async () => {
      // Uno a uno: si se corta a la mitad, al repetir solo faltan los demás
      for (const budget of missing) {
        await this.put(budget, month);
      }
      this.toaster.show(missing.length === 1 ? TEXT.limitCopied : TEXT.limitsCopied);
    });
  }

  private put({ categoryId, limitAmount }: Budget, month: string): Promise<unknown> {
    return firstValueFrom(
      this.api.invoke(upsertBudget, { body: { categoryId, limitAmount, month } }),
    );
  }

  private async run(action: () => Promise<unknown>): Promise<void> {
    if (this.busy()) {
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    try {
      await action();
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      this.error.set(displayable(error));
    } finally {
      this.busy.set(false);
      this.data.reload();
    }
  }
}
