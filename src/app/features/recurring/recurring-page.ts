import { Dialog } from '@angular/cdk/dialog';
import { Component, computed, inject, resource, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { upcoming } from '../../core/recurring/upcoming';
import { loadCatalog } from '../../core/transactions/catalog';
import { Settle } from '../../core/transactions/settle';
import { Transactions } from '../../core/transactions/transactions';
import { ActiveWorkspace } from '../../core/workspace/active-workspace';
import { Api } from '../../shared/api/api';
import { deleteRule, listRules, updateRule } from '../../shared/api/functions';
import { RecurringRule } from '../../shared/api/models';
import { formatDate, todayIn } from '../../shared/format/dates';
import { formatMoney } from '../../shared/format/money';
import { totals } from '../../shared/format/totals';
import { askToConfirm } from '../../shared/ui/confirm-dialog';
import { openForm } from '../../shared/ui/dialog-frame';
import { EmptyState } from '../../shared/ui/empty-state';
import { DisplayableError, ErrorMessage } from '../../shared/ui/error-message';
import { Figure, Figures } from '../../shared/ui/figures';
import { LoadState } from '../../shared/ui/load-state';
import { PageHeader } from '../../shared/ui/page-header';
import { Toaster } from '../../shared/ui/toast';
import { RuleDialog, RuleDialogData } from './rule-dialog';

/** Gastos e ingresos que se repiten cada mes. El servidor los anota cuando llega su día. */
@Component({
  selector: 'app-recurring-page',
  imports: [EmptyState, ErrorMessage, Figures, LoadState, PageHeader, RouterLink],
  template: `
    <app-page-header
      heading="Gastos e ingresos fijos"
      subtitle="Lo que se repite cada mes: internet, alquiler, sueldo…"
    >
      @if (active.canEdit() && hasAccounts()) {
        <button type="button" class="btn btn-primary" (click)="open()">+ Nuevo fijo</button>
      }
    </app-page-header>
    <app-load-state [of]="data" />
    @if (data.hasValue()) {
      @if (rules().length === 0) {
        @if (hasAccounts()) {
          <app-empty-state
            heading="Aún no tienes gastos ni ingresos fijos"
            description="Anótalos una vez y cada mes aparecerán solos en su día, sin volver a escribirlos."
          />
        } @else {
          <app-empty-state
            heading="Primero crea una cuenta"
            description="Cada gasto o ingreso sale de una cuenta o entra en ella."
          >
            <a class="btn btn-primary" routerLink="/accounts">Ir a Cuentas</a>
          </app-empty-state>
        }
      } @else {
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
                            [attr.aria-label]="'Confirmar ' + early.title + ', ' + early.day"
                            [attr.aria-disabled]="settle.opening() || null"
                            (click)="settle.open(early)"
                          >
                            Confirmar
                          </button>
                        }
                        <button
                          type="button"
                          class="btn"
                          [attr.aria-label]="'Editar ' + row.rule.name"
                          (click)="open(row.rule)"
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          class="btn"
                          [attr.aria-label]="
                            (row.rule.active ? 'Pausar ' : 'Reactivar ') + row.rule.name
                          "
                          [attr.aria-disabled]="busy() || null"
                          (click)="toggle(row.rule)"
                        >
                          {{ row.rule.active ? 'Pausar' : 'Reactivar' }}
                        </button>
                        <button
                          type="button"
                          class="btn btn-danger"
                          [attr.aria-label]="'Eliminar ' + row.rule.name"
                          (click)="remove(row.rule)"
                        >
                          Eliminar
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
      gap: var(--space-2);
    }
  `,
})
export class RecurringPage {
  private readonly api = inject(Api);
  private readonly dialog = inject(Dialog);
  private readonly toaster = inject(Toaster);
  private readonly transactions = inject(Transactions);
  protected readonly active = inject(ActiveWorkspace);
  protected readonly settle = inject(Settle);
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

  protected readonly groups = computed(() =>
    [
      { id: 'expenses', heading: 'Gastos fijos', type: 'EXPENSE' },
      { id: 'incomes', heading: 'Ingresos fijos', type: 'INCOME' },
    ]
      .map(({ type, ...group }) => ({
        ...group,
        rows: this.rules()
          .filter((rule) => rule.type === type)
          .sort((a, b) => a.dayOfMonth - b.dayOfMonth || a.name.localeCompare(b.name, 'es'))
          .map((rule) => this.describe(rule)),
      }))
      .filter(({ rows }) => rows.length > 0),
  );

  /** Lo que está en pausa o terminó no cuenta. */
  protected readonly figures = computed((): Figure[] => {
    const sum = (type: RecurringRule['type']) =>
      totals(
        this.rules()
          .filter((rule) => rule.type === type && rule.nextRun)
          .map((rule) => ({ amount: rule.amount, currency: this.currencyOf(rule) })),
        this.base(),
      );
    const [income, expense] = [sum('INCOME'), sum('EXPENSE')];
    const money = (amount: number) => formatMoney(amount, this.base());
    const left = Math.round((income.total - expense.total) * 100) / 100;
    return [
      {
        label: 'Ingresos fijos al mes',
        value: money(income.total),
        tone: 'income',
        detail: income.others || undefined,
      },
      {
        label: 'Gastos fijos al mes',
        value: money(expense.total),
        tone: 'expense',
        detail: expense.others || undefined,
      },
      // Con varias monedas la resta engañaría
      ...(income.others || expense.others
        ? []
        : [
            {
              label: 'Te queda después de lo fijo',
              value: money(left),
              tone: left < 0 ? ('expense' as const) : undefined,
              note: 'Cada mes, para todo lo demás.',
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
    const how = rule.isEstimated ? 'queda pendiente' : 'se anota solo';
    const today = todayIn(this.active.workspace()?.timezone ?? 'UTC');
    // Solo el de este mes: justo después de marcarlo, el siguiente invitaría a marcarlo otra vez
    const early =
      catalog && rule.nextRun?.slice(0, 7) === today.slice(0, 7)
        ? upcoming([rule], { to: rule.nextRun, today }, catalog, this.base())[0]
        : undefined;
    return {
      rule,
      early: early?.arriving ? undefined : early,
      state: !rule.active ? 'En pausa' : !rule.nextRun ? 'Terminado' : null,
      detail: [`Cada día ${rule.dayOfMonth}`, catalog?.names.get(rule.accountId), category]
        .filter(Boolean)
        .join(' · '),
      next: rule.nextRun ? `Próximo: ${formatDate(rule.nextRun, 'short')}, ${how}` : '',
      amount: formatMoney(rule.type === 'EXPENSE' ? -rule.amount : rule.amount, currency, {
        signed: true,
        symbol: currency !== this.base(),
      }),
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
      const { type, name, amount, accountId, categoryId, dayOfMonth, isEstimated } = rule;
      const { startDate, endDate, active } = rule;
      const body = {
        ...{ type, name, amount, accountId, categoryId, dayOfMonth, isEstimated },
        ...{ startDate, endDate, active: !active },
      };
      await firstValueFrom(this.api.invoke(updateRule, { ruleId: rule.id, body }));
      this.toaster.show(
        active ? 'En pausa: no se anotará hasta que lo reactives.' : 'Reactivado desde este mes.',
      );
      this.transactions.notify();
    } catch (error) {
      this.error.set(error as Error);
    } finally {
      this.busy.set(false);
    }
  }

  protected remove({ id, name }: RecurringRule): void {
    askToConfirm(this.dialog, {
      heading: '¿Eliminar este fijo?',
      message: `«${name}» no se volverá a anotar. Lo que ya se anotó se conserva.`,
      action: 'Eliminar',
      run: async () => {
        await firstValueFrom(this.api.invoke(deleteRule, { ruleId: id }));
        this.toaster.show('Eliminado.');
        this.transactions.notify();
      },
    });
  }
}
