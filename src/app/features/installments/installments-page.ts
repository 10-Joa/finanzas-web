import { Dialog } from '@angular/cdk/dialog';
import { Component, computed, inject, input, resource } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { dueUntil } from '../../core/installments/due';
import { loadCatalog } from '../../core/transactions/catalog';
import { Transactions } from '../../core/transactions/transactions';
import { ActiveWorkspace } from '../../core/workspace/active-workspace';
import { Api } from '../../shared/api/api';
import {
  deletePlan,
  deleteTransaction,
  listPlans,
  markInstallment,
} from '../../shared/api/functions';
import { Installment, InstallmentPlan } from '../../shared/api/models';
import { formatDate, monthRange, todayIn } from '../../shared/format/dates';
import { MoneyPipe, formatMoney } from '../../shared/format/money';
import { totals } from '../../shared/format/totals';
import { askToConfirm } from '../../shared/ui/confirm-dialog';
import { openForm } from '../../shared/ui/dialog-frame';
import { EmptyState } from '../../shared/ui/empty-state';
import { Figure, Figures } from '../../shared/ui/figures';
import { LoadState } from '../../shared/ui/load-state';
import { PageHeader } from '../../shared/ui/page-header';
import { Toaster } from '../../shared/ui/toast';
import { MarkDialog, MarkDialogData } from './mark-dialog';
import { PlanDialog, PlanDialogData } from './plan-dialog';
import { byUrgency, paidCount } from './schedule';
import { Value, texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    installmentPurchases: 'Compras en cuotas',
    theAmountsAreEstimatesThey:
      'Los montos son estimados: pueden variar por desgravamen o intereses.',
    newInstallmentPurchase: '+ Nueva compra en cuotas',
    youDontHaveAnyInstallment: 'Aún no tienes compras en cuotas',
    createACreditCardFirst: 'Primero crea una tarjeta de crédito',
    goToAccounts: 'Ir a Cuentas',
    ofPaid: (principalAmount: Value, plan: Value, installmentsCount: Value) =>
      `${principalAmount} · ${plan} de ${installmentsCount} pagadas`,
    finished: 'Terminada',
    scheduleIn: (principalAmount: Value, installmentsCount: Value, part: Value) =>
      `Cronograma: ${principalAmount} en ${installmentsCount} ${part}`,
    installment: 'cuota',
    installments: 'cuotas',
    ofThePurchaseLeftTo: (pendingPrincipal: Value) =>
      `Falta pagar ${pendingPrincipal} de la compra, sin contar intereses.`,
    paid: 'Pagada',
    overdue: 'Vencida',
    pending: 'Pendiente',
    estimated: (estimatedAmount: Value) => `Estimado ${estimatedAmount}`,
    markAsPaidInstallment: 'Marcar pagada la cuota ',
    markAsPaid: 'Marcar pagada',
    markAsPendingInstallment: 'Marcar pendiente la cuota ',
    markAsPending: 'Marcar pendiente',
    deletePlan: 'Eliminar plan',
    howItsRecorded: 'Cómo se registra',
    thePurchaseIsRecordedOnce:
      'La compra se anota una vez, el día que la haces, y sube lo que debes en la tarjeta. El banco te cobra la tarjeta entera, con las cuotas dentro: págala en Cuentas y elige qué cuotas entran en ese pago. Aquí solo ves cómo van; marcar una a mano no mueve dinero.',
    yourExpensesForTheMonth:
      'En tus egresos del mes cuenta el pago de la tarjeta, no la compra ni cada cuota.',
    yourExpensesCountTheWhole:
      'En tus egresos cuenta la compra entera, el día que la haces; ni el pago ni las cuotas se suman otra vez.',
    payTheCardInAccounts: 'Pagar la tarjeta en Cuentas',
    youOweOnCards: 'Debes en tarjetas',
    inInstallments: 'En cuotas',
    whatsLeftOfThesePurchases: 'Lo que falta de estas compras.',
    outsideInstallments: 'Fuera de cuotas',
    yourOtherCardPurchases: 'Tus demás compras con tarjeta.',
    dueThisMonthApprox: 'Por pagar este mes (aprox.)',
    includesOverdueInstallments: 'Incluye cuotas vencidas.',
    backToPending: '¿Volver a pendiente?',
    installmentOfWillNoLonger: (number: Value, description: Value) =>
      `La cuota ${number} de «${description}» deja de estar pagada. El pago de la tarjeta, si lo anotaste, no cambia. Si se sumó un interés, se quita.`,
    setBackToPending: 'Volver a pendiente',
    theInstallmentIsPendingAgain: 'La cuota vuelve a estar pendiente.',
    undoThisPayment: '¿Deshacer este pago?',
    installmentOfIsPendingAgain: (number: Value, description: Value) =>
      `La cuota ${number} de «${description}» vuelve a estar pendiente, y el dinero, a tu cuenta. Si se anotó un interés, también se borra.`,
    undoPayment: 'Deshacer pago',
    paymentUndone: 'Pago deshecho.',
    deleteThisPlan: '¿Eliminar este plan?',
    theScheduleOfIsDeleted: (description: Value) =>
      `Se borra el cronograma de «${description}». La compra, si la anotaste, se conserva: para borrarla también, búscala en Semana.`,
    planDeleted: 'Plan eliminado.',
    recordACardPurchase:
      'Anota una compra con tarjeta y verás cuánto pagas cada mes y cuánto falta.',
    installmentsNeedACard: 'Las cuotas se pagan a una tarjeta. Créala en Cuentas y vuelve aquí.',
  },
  en: {
    installmentPurchases: 'Installment plans',
    theAmountsAreEstimatesThey: 'Amounts are estimates: interest or insurance can change them.',
    newInstallmentPurchase: '+ New installment plan',
    youDontHaveAnyInstallment: 'You don’t have any installment plans yet',
    createACreditCardFirst: 'Create a credit card first',
    goToAccounts: 'Go to Accounts',
    ofPaid: (principalAmount: Value, plan: Value, installmentsCount: Value) =>
      `${principalAmount} · ${plan} of ${installmentsCount} paid`,
    finished: 'Paid off',
    scheduleIn: (principalAmount: Value, installmentsCount: Value, part: Value) =>
      `Schedule: ${principalAmount} in ${installmentsCount} ${part}`,
    installment: 'installment',
    installments: 'installments',
    ofThePurchaseLeftTo: (pendingPrincipal: Value) =>
      `${pendingPrincipal} left to pay, not counting interest.`,
    paid: 'Paid',
    overdue: 'Overdue',
    pending: 'Pending',
    estimated: (estimatedAmount: Value) => `Estimated ${estimatedAmount}`,
    markAsPaidInstallment: 'Mark as paid: installment ',
    markAsPaid: 'Mark as paid',
    markAsPendingInstallment: 'Mark as pending: installment ',
    markAsPending: 'Mark as pending',
    deletePlan: 'Delete plan',
    howItsRecorded: 'How it works',
    thePurchaseIsRecordedOnce:
      'The purchase is added once, on the day you make it, and adds to what you owe on the card. The bank bills you for the whole card, installments included: pay it in Accounts and choose which installments the payment covers. This page just tracks your progress; marking an installment by hand doesn’t move money.',
    yourExpensesForTheMonth:
      'Your monthly expenses count the card payment, not the purchase or each installment.',
    yourExpensesCountTheWhole:
      'Your expenses count the whole purchase on the day you make it. The payment and the installments aren’t counted again.',
    payTheCardInAccounts: 'Pay the card in Accounts',
    youOweOnCards: 'You owe on your cards',
    inInstallments: 'In installments',
    whatsLeftOfThesePurchases: 'Left to pay on these purchases.',
    outsideInstallments: 'Not in installments',
    yourOtherCardPurchases: 'Your other card purchases.',
    dueThisMonthApprox: 'Due this month (approx.)',
    includesOverdueInstallments: 'Includes overdue installments.',
    backToPending: 'Mark as pending?',
    installmentOfWillNoLonger: (number: Value, description: Value) =>
      `Installment ${number} of “${description}” will no longer be marked as paid. The card payment, if you added it, won’t change. Any interest added will be removed.`,
    setBackToPending: 'Mark as pending',
    theInstallmentIsPendingAgain: 'The installment is pending again.',
    undoThisPayment: 'Undo this payment?',
    installmentOfIsPendingAgain: (number: Value, description: Value) =>
      `Installment ${number} of “${description}” will go back to pending, and the money will return to your account. Any interest added will be deleted too.`,
    undoPayment: 'Undo payment',
    paymentUndone: 'Payment undone.',
    deleteThisPlan: 'Delete this plan?',
    theScheduleOfIsDeleted: (description: Value) =>
      `The schedule for “${description}” will be deleted. The purchase itself, if you added it, stays: to delete it too, find it in Week.`,
    planDeleted: 'Plan deleted.',
    recordACardPurchase:
      'Add a card purchase to see how much you pay each month and how much is left.',
    installmentsNeedACard:
      'You pay installments through a credit card. Create one in Accounts, then come back here.',
  },
});

/** Compras en cuotas: cuánto falta, y el cronograma de la elegida, que va en la dirección. */
@Component({
  selector: 'app-installments-page',
  imports: [EmptyState, Figures, LoadState, MoneyPipe, PageHeader, RouterLink],
  template: `
    <app-page-header [heading]="t.installmentPurchases" [subtitle]="t.theAmountsAreEstimatesThey">
      @if (active.canEdit() && hasCards()) {
        <button type="button" class="btn btn-primary" (click)="create()">
          {{ t.newInstallmentPurchase }}
        </button>
      }
    </app-page-header>
    <app-load-state [of]="data" />
    @if (data.hasValue()) {
      @if (plans().length === 0) {
        @if (hasCards()) {
          <app-empty-state
            [heading]="t.youDontHaveAnyInstallment"
            [description]="t.recordACardPurchase"
          />
        } @else {
          <app-empty-state
            [heading]="t.createACreditCardFirst"
            [description]="t.installmentsNeedACard"
          >
            <a class="btn btn-primary" routerLink="/accounts">{{ t.goToAccounts }}</a>
          </app-empty-state>
        }
      } @else {
        <app-figures [items]="figures()" />
        <div class="plans" [style.--plans]="plans().length">
          @for (plan of plans(); track plan.id) {
            <a
              class="card plan"
              [routerLink]="[]"
              [queryParams]="{ plan: plan.id }"
              [attr.aria-current]="plan.id === selected()?.id ? 'true' : null"
            >
              <strong>{{ plan.description }} · {{ cardName(plan) }}</strong>
              <span class="hint">
                {{
                  t.ofPaid(
                    plan.principalAmount | money: currencyOf(plan),
                    paid(plan),
                    plan.installmentsCount
                  )
                }}
              </span>
              <span class="track">
                <span [style.inline-size.%]="(paid(plan) / plan.installmentsCount) * 100"></span>
              </span>
              @if (plan.status === 'DONE') {
                <span class="tag">{{ t.finished }}</span>
              }
            </a>
            @if (plan.id === selected()?.id) {
              <section class="card schedule" aria-labelledby="schedule">
                <h2 id="schedule">
                  {{
                    t.scheduleIn(
                      plan.principalAmount | money: currencyOf(plan),
                      plan.installmentsCount,
                      plan.installmentsCount === 1 ? t.installment : t.installments
                    )
                  }}
                </h2>
                @if (plan.status === 'ACTIVE') {
                  <p class="hint">
                    {{ t.ofThePurchaseLeftTo(plan.pendingPrincipal | money: currencyOf(plan)) }}
                  </p>
                }
                <ul class="rows">
                  @for (one of plan.installments; track one.number) {
                    <li>
                      <div>
                        <p>
                          {{ one.number }} · {{ short(one.dueDate) }}
                          @if (one.status === 'PAID') {
                            <span class="tag">{{ t.paid }}</span>
                          } @else if (one.dueDate < today()) {
                            <span class="tag late">{{ t.overdue }}</span>
                          } @else {
                            <span class="tag quiet">{{ t.pending }}</span>
                          }
                        </p>
                        @if (one.actualAmount && one.actualAmount !== one.estimatedAmount) {
                          <p class="hint">
                            {{
                              t.estimated(
                                one.estimatedAmount
                                  | money
                                    : currencyOf(plan)
                                    : { symbol: currencyOf(plan) !== base() }
                              )
                            }}
                          </p>
                        }
                      </div>
                      <strong [class.done]="one.status === 'PAID'">{{
                        one.actualAmount ?? one.estimatedAmount
                          | money: currencyOf(plan) : { symbol: currencyOf(plan) !== base() }
                      }}</strong>
                      @if (active.canEdit()) {
                        @if (one.status === 'PENDING') {
                          <button
                            type="button"
                            class="btn"
                            [attr.aria-label]="t.markAsPaidInstallment + one.number"
                            (click)="mark(plan, one)"
                          >
                            {{ t.markAsPaid }}
                          </button>
                        } @else {
                          <button
                            type="button"
                            class="btn"
                            [attr.aria-label]="t.markAsPendingInstallment + one.number"
                            (click)="undo(plan, one)"
                          >
                            {{ t.markAsPending }}
                          </button>
                        }
                      }
                    </li>
                  }
                </ul>
                @if (active.canEdit() && paid(plan) === 0) {
                  <button type="button" class="btn btn-danger" (click)="remove(plan)">
                    {{ t.deletePlan }}
                  </button>
                }
              </section>
            }
          }
        </div>
        <section class="notice" aria-labelledby="how">
          <h2 id="how">{{ t.howItsRecorded }}</h2>
          <p>
            {{ t.thePurchaseIsRecordedOnce }}
            @if (countsOnPayment()) {
              {{ t.yourExpensesForTheMonth }}
            } @else {
              {{ t.yourExpensesCountTheWhole }}
            }
          </p>
          <a class="link" routerLink="/accounts">{{ t.payTheCardInAccounts }}</a>
        </section>
      }
    }
  `,
  styleUrl: './installments-page.scss',
})
export class InstallmentsPage {
  protected readonly t = TEXT;
  private readonly api = inject(Api);
  private readonly dialog = inject(Dialog);
  private readonly router = inject(Router);
  private readonly toaster = inject(Toaster);
  private readonly transactions = inject(Transactions);
  protected readonly active = inject(ActiveWorkspace);
  /** De la dirección: `?plan=…`. */
  readonly plan = input<string>();

  protected readonly short = (date: string) => formatDate(date, 'short');
  protected readonly paid = paidCount;
  protected readonly base = computed(() => this.active.workspace()?.baseCurrency ?? '');
  protected readonly today = computed(() => todayIn(this.active.workspace()?.timezone ?? 'UTC'));

  /** Lo elige cada espacio en Ajustes. */
  protected readonly countsOnPayment = computed(
    () => this.active.workspace()?.cardAccountingMode !== 'ON_PURCHASE',
  );
  protected readonly data = resource({
    params: () => this.active.id() ?? undefined,
    loader: async () => {
      const [catalog, plans] = await Promise.all([
        loadCatalog(this.api, this.active),
        firstValueFrom(this.api.invoke(listPlans)),
      ]);
      return { catalog, plans };
    },
  });
  private readonly accounts = computed(() =>
    this.data.hasValue() ? this.data.value().catalog.accounts : [],
  );
  private readonly cards = computed(() =>
    this.accounts().filter(({ type, archived }) => type === 'CREDIT_CARD' && !archived),
  );
  protected readonly hasCards = computed(() => this.cards().length > 0);
  protected readonly plans = computed(() =>
    this.data.hasValue() ? byUrgency(this.data.value().plans) : [],
  );
  protected readonly selected = computed(
    () => this.plans().find(({ id }) => id === this.plan()) ?? this.plans().at(0),
  );

  protected readonly figures = computed((): Figure[] => {
    if (!this.data.hasValue()) {
      return [];
    }
    const { balances } = this.data.value().catalog;
    const figure = (label: string, items: { amount: number; currency: string }[]): Figure => {
      const { total, others } = totals(items, this.base());
      return { label, value: formatMoney(total, this.base()), detail: others || undefined };
    };
    const debts = this.cards().map(({ id, currency }) => ({
      id,
      currency,
      amount: Math.max(0, -(balances.get(id) ?? 0)),
    }));
    const pending = (cardId: string) =>
      this.plans()
        .filter(({ cardAccountId }) => cardAccountId === cardId)
        .reduce((sum, { pendingPrincipal }) => sum + pendingPrincipal, 0);
    const { to } = monthRange(this.today().slice(0, 7));
    const due = dueUntil(this.plans(), { to, today: this.today() });
    const month = due.map(({ plan, installment }) => ({
      amount: installment.estimatedAmount,
      currency: this.currencyOf(plan),
    }));
    return [
      figure(TEXT.youOweOnCards, debts),
      {
        ...figure(
          TEXT.inInstallments,
          this.plans().map((plan) => ({
            amount: plan.pendingPrincipal,
            currency: this.currencyOf(plan),
          })),
        ),
        note: TEXT.whatsLeftOfThesePurchases,
      },
      {
        ...figure(
          TEXT.outsideInstallments,
          debts.map(({ id, currency, amount }) => ({
            currency,
            amount: Math.max(0, amount - pending(id)),
          })),
        ),
        note: TEXT.yourOtherCardPurchases,
      },
      {
        ...figure(TEXT.dueThisMonthApprox, month),
        tone: month.length > 0 ? 'expense' : undefined,
        note: due.some(({ overdue }) => overdue) ? TEXT.includesOverdueInstallments : undefined,
      },
    ];
  });

  constructor() {
    this.transactions.onChange(() => this.data.reload());
  }

  protected currencyOf({ cardAccountId }: InstallmentPlan): string {
    return this.accounts().find(({ id }) => id === cardAccountId)?.currency ?? this.base();
  }

  protected cardName({ cardAccountId }: InstallmentPlan): string {
    const names = this.data.hasValue() ? this.data.value().catalog.names : undefined;
    return names?.get(cardAccountId) ?? '—';
  }

  protected create(): void {
    if (!this.data.hasValue()) {
      return;
    }
    const data: PlanDialogData = this.data.value();
    openForm<InstallmentPlan>(this.dialog, PlanDialog, data).closed.subscribe((created) => {
      if (created) {
        void this.router.navigate([], { queryParams: { plan: created.id } });
      }
    });
  }

  protected mark(plan: InstallmentPlan, installment: Installment): void {
    const data: MarkDialogData = { plan, installment, currency: this.currencyOf(plan) };
    openForm(this.dialog, MarkDialog, data);
  }

  protected undo(plan: InstallmentPlan, installment: Installment): void {
    const { number, paidSeparately, paymentTransactionId } = installment;
    if (!paidSeparately || !paymentTransactionId) {
      askToConfirm(this.dialog, {
        heading: TEXT.backToPending,
        message: TEXT.installmentOfWillNoLonger(number, plan.description),
        action: TEXT.setBackToPending,
        run: async () => {
          await firstValueFrom(
            this.api.invoke(markInstallment, { planId: plan.id, number, body: { paid: false } }),
          );
          this.toaster.show(TEXT.theInstallmentIsPendingAgain);
          this.transactions.notify();
        },
      });
      return;
    }
    // Una cuota de antes: se pagaba por separado, con su propio movimiento
    askToConfirm(this.dialog, {
      heading: TEXT.undoThisPayment,
      message: TEXT.installmentOfIsPendingAgain(number, plan.description),
      action: TEXT.undoPayment,
      run: async () => {
        // Sin «Deshacer» en el aviso: el servidor no deja recuperar el pago de una cuota; se vuelve a pagar
        await firstValueFrom(
          this.api.invoke(deleteTransaction, { transactionId: paymentTransactionId }),
        );
        this.toaster.show(TEXT.paymentUndone);
        this.transactions.notify();
      },
    });
  }

  protected remove({ id, description }: InstallmentPlan): void {
    askToConfirm(this.dialog, {
      heading: TEXT.deleteThisPlan,
      message: TEXT.theScheduleOfIsDeleted(description),
      action: TEXT.deletePlan,
      run: async () => {
        await firstValueFrom(this.api.invoke(deletePlan, { planId: id }));
        this.toaster.show(TEXT.planDeleted);
        this.transactions.notify();
      },
    });
  }
}
