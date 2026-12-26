import { Dialog } from '@angular/cdk/dialog';
import { Component, computed, inject, input, linkedSignal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiError } from '../../core/http/api-error';
import { Catalog } from '../../core/transactions/catalog';
import { Transactions } from '../../core/transactions/transactions';
import { ActiveWorkspace } from '../../core/workspace/active-workspace';
import { Api } from '../../shared/api/api';
import { deleteContribution, deleteTransaction, getTransaction } from '../../shared/api/functions';
import { Contribution, Goal } from '../../shared/api/models';
import { formatDate, todayIn } from '../../shared/format/dates';
import { formatMoney } from '../../shared/format/money';
import { askToConfirm } from '../../shared/ui/confirm-dialog';
import { openForm } from '../../shared/ui/dialog-frame';
import { Toaster } from '../../shared/ui/toast';
import { ContributionDialog, ContributionDialogData } from './contribution-dialog';
import { byMonth, hasRhythm, lastMonths } from './goal';

/** Cuántos se ven de una vez. */
const PAGE = 20;

/** Lo que se puso y se retiró: por mes, y uno por uno. */
@Component({
  selector: 'app-goal-contributions',
  template: `
    @if (contributions().length > 0) {
      <section class="card" aria-labelledby="by-month">
        <h3 id="by-month">Aportes mes a mes</h3>
        <ul class="months">
          @for (one of months(); track one.name) {
            <li>
              <strong [class.out]="one.negative">{{ one.amount }}</strong>
              <span class="column" aria-hidden="true">
                <span [class.out]="one.negative" [style.block-size.%]="one.share"></span>
              </span>
              <span class="hint">{{ one.name }}</span>
            </li>
          }
        </ul>
        <p class="hint">{{ average() }}</p>
      </section>
    }
    <section class="card" aria-labelledby="contributions">
      <h3 id="contributions">Tus aportes</h3>
      @if (contributions().length === 0) {
        <p class="hint">
          Aún no hay aportes. Con «Agregar aporte» mueves dinero a tu cuenta de ahorro, o solo
          apuntas lo que ya tienes guardado.
        </p>
      }
      <ul aria-label="Aportes por mes">
        @for (month of groups(); track month.name) {
          <li>
            <h4>{{ month.name }}</h4>
            <ul class="rows">
              @for (row of month.rows; track row.one.id) {
                <li>
                  <div>
                    <p class="name">{{ row.title }}</p>
                    <p class="hint">{{ row.detail }}</p>
                  </div>
                  <strong [class.out]="row.one.amount < 0" [class.in]="row.one.amount > 0">{{
                    row.amount
                  }}</strong>
                  @if (active.canEdit()) {
                    <div class="buttons">
                      <button
                        type="button"
                        class="btn"
                        [attr.aria-label]="'Editar ' + row.says"
                        (click)="edit(row.one)"
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        class="btn btn-danger"
                        [attr.aria-label]="'Eliminar ' + row.says"
                        (click)="remove(row.one, row.says)"
                      >
                        Eliminar
                      </button>
                    </div>
                  }
                </li>
              }
            </ul>
          </li>
        }
      </ul>
      @if (contributions().length > limit()) {
        <button type="button" class="btn" (click)="limit.set(limit() + PAGE)">
          Ver más ({{ contributions().length - limit() }})
        </button>
      }
    </section>
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--space-4);
    }
    h3,
    h4 {
      margin: 0;
      font-size: var(--text-h2);
    }
    h4 {
      margin-block: var(--space-4) var(--space-2);
      color: var(--color-text-muted);
      font-size: var(--text-sm);
    }
    ul {
      list-style: none;
    }
    .months {
      display: grid;
      grid-template-columns: repeat(6, minmax(0, 1fr));
      gap: var(--space-2);
      margin-block: var(--space-3);

      li {
        display: grid;
        gap: var(--space-1);
        justify-items: center;
      }
      strong {
        font-size: var(--text-sm);
        white-space: nowrap;
      }
      @media (width < 480px) {
        gap: var(--space-1);

        strong {
          font-size: 0.6875rem;
        }
      }
    }
    .column {
      display: flex;
      align-items: flex-end;
      inline-size: 100%;
      max-inline-size: 72px;
      block-size: 120px;
      border-block-end: 1px solid var(--color-border);

      span {
        inline-size: 100%;
        border-radius: 6px 6px 0 0;
        background: var(--color-primary);
      }
      .out {
        background: var(--color-level-high);
      }
    }
    .name {
      font-weight: 600;
    }
    strong {
      font-variant-numeric: tabular-nums;
    }
    .in {
      color: var(--color-income);
    }
    strong.out {
      color: var(--color-expense);
    }
    .buttons {
      display: flex;
      gap: var(--space-2);

      .btn {
        padding-inline: var(--space-3);
        font-size: var(--text-sm);
      }
    }
  `,
})
export class GoalContributions {
  private readonly api = inject(Api);
  private readonly dialog = inject(Dialog);
  private readonly toaster = inject(Toaster);
  private readonly transactions = inject(Transactions);
  protected readonly active = inject(ActiveWorkspace);
  readonly goal = input.required<Goal>();
  readonly catalog = input.required<Catalog>();
  /** Del más reciente al más antiguo. */
  readonly contributions = input.required<readonly Contribution[]>();

  protected readonly PAGE = PAGE;
  protected readonly limit = linkedSignal({
    source: () => this.goal().id,
    computation: () => PAGE,
  });
  private readonly today = computed(() => todayIn(this.active.workspace()?.timezone ?? 'UTC'));
  private readonly recent = computed(() => lastMonths(this.contributions(), this.today()));
  protected readonly months = computed(() =>
    this.recent().map(({ month, amount, share }) => ({
      share,
      negative: amount < 0,
      name: formatDate(month, 'month').slice(0, 3),
      amount: formatMoney(amount, this.goal().currency, { symbol: false }),
    })),
  );
  /** Se dice cómo sale, con las cifras que están justo encima. */
  protected readonly average = computed(() => {
    const total = this.recent().reduce((sum, { amount }) => sum + amount, 0);
    return hasRhythm(this.contributions(), this.today())
      ? `En estos 6 meses juntaste ${this.money(total)}: un promedio de ${this.money(total / 6)} al mes.`
      : `En estos 6 meses juntaste ${this.money(total)}.`;
  });
  protected readonly groups = computed(() =>
    byMonth(this.contributions().slice(0, this.limit())).map(({ name, rows }) => ({
      name,
      rows: rows.map((one) => {
        const kind = one.amount < 0 ? 'Retiro' : 'Aporte';
        const [day, amount] = [formatDate(one.date), this.money(one.amount)];
        return {
          one,
          title: one.note ?? kind,
          detail: [
            day,
            one.transactionId ? 'Movió dinero entre tus cuentas' : 'Solo apuntado',
          ].join(' · '),
          amount,
          says: `${(one.note ?? kind).toLowerCase()}, ${day}, ${amount}`,
        };
      }),
    })),
  );

  private money(amount: number): string {
    return formatMoney(amount, this.goal().currency);
  }

  /** El que movió dinero es una transferencia: se corrige ahí y el aporte la sigue. */
  protected async edit(original: Contribution): Promise<void> {
    if (!original.transactionId) {
      const data: ContributionDialogData = { goal: this.goal(), catalog: this.catalog(), original };
      openForm(this.dialog, ContributionDialog, data);
      return;
    }
    try {
      const { transactionId } = original;
      const movement = await firstValueFrom(this.api.invoke(getTransaction, { transactionId }));
      await this.transactions.open({
        original: movement,
        heading: original.amount < 0 ? 'Editar retiro' : 'Editar aporte',
      });
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      this.toaster.show(error.message);
    }
  }

  protected remove(one: Contribution, says: string): void {
    const { id: goalId, saved } = this.goal();
    if (Math.round((saved - one.amount) * 100) < 0) {
      this.toaster.show('Hay retiros que usan ese dinero: elimínalos primero.');
      return;
    }
    const kind = one.amount < 0 ? 'retiro' : 'aporte';
    const { transactionId } = one;
    askToConfirm(this.dialog, {
      heading: `¿Eliminar este ${kind}?`,
      message: `Se elimina ${says}. ${
        transactionId
          ? 'También se elimina la transferencia: el dinero vuelve a la cuenta de donde salió.'
          : 'No cambia el saldo de tus cuentas.'
      } No se puede deshacer.`,
      action: 'Eliminar',
      run: async () => {
        await firstValueFrom(
          transactionId
            ? this.api.invoke(deleteTransaction, { transactionId })
            : this.api.invoke(deleteContribution, { goalId, contributionId: one.id }),
        );
        this.toaster.show(one.amount < 0 ? 'Retiro eliminado.' : 'Aporte eliminado.');
        this.transactions.notify();
      },
    });
  }
}
