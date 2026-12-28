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
import { Value, texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    contributionsMonthByMonth: 'Aportes mes a mes',
    yourContributions: 'Tus aportes',
    thereAreNoContributionsYet:
      'Aún no hay aportes. Con «Agregar aporte» mueves dinero a tu cuenta de ahorro, o solo apuntas lo que ya tienes guardado.',
    contributionsByMonth: 'Aportes por mes',
    editOne: 'Editar ',
    edit: 'Editar',
    deleteOne: 'Eliminar ',
    deleteIt: 'Eliminar',
    viewMore: (limit: Value) => `Ver más (${limit})`,
    inThese6MonthsYou: (total: Value, total2: Value) =>
      `En estos 6 meses juntaste ${total}: un promedio de ${total2} al mes.`,
    inThese6MonthsTotal: (total: Value) => `En estos 6 meses juntaste ${total}.`,
    withdrawal: 'Retiro',
    contribution: 'Aporte',
    itMovedMoneyBetweenYour: 'Movió dinero entre tus cuentas',
    onlyNotedDown: 'Solo apuntado',
    editWithdrawal: 'Editar retiro',
    editContribution: 'Editar aporte',
    someWithdrawalsUseThatMoney: 'Hay retiros que usan ese dinero: elimínalos primero.',
    thisDeletesThisCantBe: (says: Value, part: Value) =>
      `Se elimina ${says}. ${part} No se puede deshacer.`,
    theTransferIsDeletedToo:
      'También se elimina la transferencia: el dinero vuelve a la cuenta de donde salió.',
    itDoesntChangeYourAccount: 'No cambia el saldo de tus cuentas.',
    withdrawalDeleted: 'Retiro eliminado.',
    contributionDeleted: 'Aporte eliminado.',
    deleteThisWithdrawal: '¿Eliminar este retiro?',
    deleteThisContribution: '¿Eliminar este aporte?',
  },
  en: {
    contributionsMonthByMonth: 'Contributions by month',
    yourContributions: 'Your contributions',
    thereAreNoContributionsYet:
      'No contributions yet. Use “Add contribution” to move money to your savings account, or just to keep track of what you’ve already saved.',
    contributionsByMonth: 'Contributions by month',
    editOne: 'Edit ',
    edit: 'Edit',
    deleteOne: 'Delete ',
    deleteIt: 'Delete',
    viewMore: (limit: Value) => `View more (${limit})`,
    inThese6MonthsYou: (total: Value, total2: Value) =>
      `Over these 6 months you saved ${total}, an average of ${total2} a month.`,
    inThese6MonthsTotal: (total: Value) => `Over these 6 months you saved ${total}.`,
    withdrawal: 'Withdrawal',
    contribution: 'Contribution',
    itMovedMoneyBetweenYour: 'Moved between your accounts',
    onlyNotedDown: 'Tracked only',
    editWithdrawal: 'Edit withdrawal',
    editContribution: 'Edit contribution',
    someWithdrawalsUseThatMoney: 'Some withdrawals use that money. Delete them first.',
    thisDeletesThisCantBe: (says: Value, part: Value) =>
      `This will delete ${says}. ${part} This can’t be undone.`,
    theTransferIsDeletedToo:
      'The transfer will be deleted too, and the money will go back to the account it came from.',
    itDoesntChangeYourAccount: 'Your account balances won’t change.',
    withdrawalDeleted: 'Withdrawal deleted.',
    contributionDeleted: 'Contribution deleted.',
    deleteThisWithdrawal: 'Delete this withdrawal?',
    deleteThisContribution: 'Delete this contribution?',
  },
});

/** Cuántos se ven de una vez. */
const PAGE = 20;

/** Lo que se puso y se retiró: por mes, y uno por uno. */
@Component({
  selector: 'app-goal-contributions',
  template: `
    @if (contributions().length > 0) {
      <section class="card" aria-labelledby="by-month">
        <h3 id="by-month">{{ t.contributionsMonthByMonth }}</h3>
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
      <h3 id="contributions">{{ t.yourContributions }}</h3>
      @if (contributions().length === 0) {
        <p class="hint">
          {{ t.thereAreNoContributionsYet }}
        </p>
      }
      <ul [attr.aria-label]="t.contributionsByMonth">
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
                        [attr.aria-label]="t.editOne + row.says"
                        (click)="edit(row.one)"
                      >
                        {{ t.edit }}
                      </button>
                      <button
                        type="button"
                        class="btn btn-danger"
                        [attr.aria-label]="t.deleteOne + row.says"
                        (click)="remove(row.one, row.says)"
                      >
                        {{ t.deleteIt }}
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
          {{ t.viewMore(contributions().length - limit()) }}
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
  protected readonly t = TEXT;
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
      ? TEXT.inThese6MonthsYou(this.money(total), this.money(total / 6))
      : TEXT.inThese6MonthsTotal(this.money(total));
  });
  protected readonly groups = computed(() =>
    byMonth(this.contributions().slice(0, this.limit())).map(({ name, rows }) => ({
      name,
      rows: rows.map((one) => {
        const kind = one.amount < 0 ? TEXT.withdrawal : TEXT.contribution;
        const [day, amount] = [formatDate(one.date), this.money(one.amount)];
        return {
          one,
          title: one.note ?? kind,
          detail: [day, one.transactionId ? TEXT.itMovedMoneyBetweenYour : TEXT.onlyNotedDown].join(
            ' · ',
          ),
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
        heading: original.amount < 0 ? TEXT.editWithdrawal : TEXT.editContribution,
      });
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      this.toaster.show(error.message);
    }
  }

  protected remove(one: Contribution, says: string): void {
    const { id: goalId, saved } = this.goal();
    if (Math.round((saved - one.amount) * 100) < 0) {
      this.toaster.show(TEXT.someWithdrawalsUseThatMoney);
      return;
    }
    const { transactionId } = one;
    askToConfirm(this.dialog, {
      heading: one.amount < 0 ? TEXT.deleteThisWithdrawal : TEXT.deleteThisContribution,
      message: TEXT.thisDeletesThisCantBe(
        says,
        transactionId ? TEXT.theTransferIsDeletedToo : TEXT.itDoesntChangeYourAccount,
      ),
      action: TEXT.deleteIt,
      run: async () => {
        await firstValueFrom(
          transactionId
            ? this.api.invoke(deleteTransaction, { transactionId })
            : this.api.invoke(deleteContribution, { goalId, contributionId: one.id }),
        );
        this.toaster.show(one.amount < 0 ? TEXT.withdrawalDeleted : TEXT.contributionDeleted);
        this.transactions.notify();
      },
    });
  }
}
