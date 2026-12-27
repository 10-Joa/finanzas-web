import { Dialog } from '@angular/cdk/dialog';
import { Component, computed, inject, input, resource, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { displayable } from '../../core/forms/api-form';
import { ApiError } from '../../core/http/api-error';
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
import { addMonths, formatDate, isDate, monthRange, todayIn } from '../../shared/format/dates';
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
    <app-page-header heading="Presupuestos" [subtitle]="subtitle()">
      <div class="tools">
        <app-period-nav
          unit="mes"
          [previous]="{ month: near(-1) }"
          [today]="{}"
          [next]="{ month: near(1) }"
        />
        @if (active.canEdit() && data.hasValue()) {
          <button type="button" class="btn btn-primary" (click)="edit({})">+ Nuevo límite</button>
        }
      </div>
    </app-page-header>
    <app-error-message [error]="error()" />
    <app-load-state [of]="data" />
    @if (data.hasValue()) {
      @if (lines().length > 0) {
        <app-figures [items]="figures()" />
        <p class="hint criterion">
          Cada compra cuenta el día que la haces, también con tarjeta. Un límite incluye las
          subcategorías.
        </p>
        <ul class="card rows" aria-label="Límites">
          @for (line of lines(); track line.budget.id) {
            <li>
              <div>
                <div class="line">
                  <h2>{{ line.name }}</h2>
                  <p>
                    <strong>{{ line.spent | money: base() }}</strong> de
                    {{ line.budget.limitAmount | money: base() }}
                  </p>
                </div>
                <app-progress-bar [percent]="line.percent" />
                <p class="hint">
                  <span [class]="line.level">{{ says(line) }}</span>
                  @if (line.inside) {
                    · Ya cuenta dentro de su categoría
                  }
                </p>
              </div>
              @if (active.canEdit()) {
                <div class="buttons">
                  <button
                    type="button"
                    class="btn"
                    [attr.aria-label]="'Cambiar el límite de ' + line.name"
                    (click)="edit({ original: { budget: line.budget, name: line.name } })"
                  >
                    Cambiar
                  </button>
                  <button
                    type="button"
                    class="btn"
                    [attr.aria-label]="'Quitar el límite de ' + line.name"
                    [attr.aria-disabled]="busy() || null"
                    (click)="remove(line)"
                  >
                    Quitar
                  </button>
                </div>
              }
            </li>
          }
        </ul>
      } @else {
        <app-empty-state
          heading="Aún no hay límites para este mes"
          [description]="
            active.canEdit()
              ? 'Toca «+ Nuevo límite» y elige cuánto quieres gastar en una categoría, como Comida. Si aún no la tienes, la creas ahí mismo.'
              : 'Cuando alguien ponga un límite a una categoría, aquí se verá cuánto queda.'
          "
        />
      }
      @if (active.canEdit() && missing().length > 0) {
        <section class="card" aria-labelledby="copy">
          <h2 id="copy">{{ copyTitle() }}</h2>
          <p class="hint">{{ missingNames() }}</p>
          <button type="button" class="btn" [attr.aria-disabled]="busy() || null" (click)="copy()">
            {{ busy() ? 'Un momento…' : 'Copiar los de ' + previousName() }}
          </button>
        </section>
      }
      @if (others().length > 0) {
        <section class="card" aria-labelledby="others">
          <h2 id="others">Gastos sin límite</h2>
          <ul class="rows">
            @for (one of others(); track one.id) {
              <li>
                <span>{{ one.name }}</span>
                <strong>{{ one.amount | money: base() }}</strong>
                @if (active.canEdit() && !one.archived) {
                  <button
                    type="button"
                    class="btn"
                    [attr.aria-label]="'Poner límite a ' + one.name"
                    (click)="edit({ categoryId: one.id })"
                  >
                    Poner límite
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
  protected readonly previousName = computed(() =>
    formatDate(this.near(-1), 'month').split(' ')[0].toLowerCase(),
  );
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
    return `En ${this.previousName()} tenías ${many} ${many === 1 ? 'límite' : 'límites'}${some ? ' más' : ''}`;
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
      { label: 'Límite del mes', value: this.money(limit) },
      { label: 'Gastado', value: this.money(spent), note: 'En las categorías con límite.' },
      {
        label: left < 0 ? 'Te pasaste por' : 'Te queda',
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
    return days === 1 ? 'Hoy es el último día del mes.' : `Para ${days} días, contando hoy.`;
  }

  protected says({ level, left, budget, spent }: BudgetLine): string {
    if (level === 'over') {
      return `Te pasaste por ${this.money(-left)}`;
    }
    if (budget.limitAmount === 0) {
      return 'No quieres gastar aquí, y vas bien';
    }
    if (left === 0) {
      return 'Llegaste justo al límite';
    }
    const text = `Quedan ${this.money(left)}`;
    return level === 'near'
      ? `${text}: ya casi llegas`
      : spent === 0
        ? `${text}, sin gastos`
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
      this.toaster.show(`Quitaste el límite de ${name}.`, {
        label: 'Deshacer',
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
      this.toaster.show(missing.length === 1 ? 'Límite copiado.' : 'Límites copiados.');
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
