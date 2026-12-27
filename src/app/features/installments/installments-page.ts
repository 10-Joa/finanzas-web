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

/** Compras en cuotas: cuánto falta, y el cronograma de la elegida, que va en la dirección. */
@Component({
  selector: 'app-installments-page',
  imports: [EmptyState, Figures, LoadState, MoneyPipe, PageHeader, RouterLink],
  template: `
    <app-page-header
      heading="Compras en cuotas"
      subtitle="Los montos son estimados: pueden variar por desgravamen o intereses."
    >
      @if (active.canEdit() && hasCards()) {
        <button type="button" class="btn btn-primary" (click)="create()">
          + Nueva compra en cuotas
        </button>
      }
    </app-page-header>
    <app-load-state [of]="data" />
    @if (data.hasValue()) {
      @if (plans().length === 0) {
        @if (hasCards()) {
          <app-empty-state
            heading="Aún no tienes compras en cuotas"
            description="Anota una compra con tarjeta y verás cuánto pagas cada mes y cuánto falta."
          />
        } @else {
          <app-empty-state
            heading="Primero crea una tarjeta de crédito"
            description="Las cuotas se pagan a una tarjeta. Créala en Cuentas y vuelve aquí."
          >
            <a class="btn btn-primary" routerLink="/accounts">Ir a Cuentas</a>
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
                {{ plan.principalAmount | money: currencyOf(plan) }} · {{ paid(plan) }} de
                {{ plan.installmentsCount }} pagadas
              </span>
              <span class="track">
                <span [style.inline-size.%]="(paid(plan) / plan.installmentsCount) * 100"></span>
              </span>
              @if (plan.status === 'DONE') {
                <span class="tag">Terminada</span>
              }
            </a>
            @if (plan.id === selected()?.id) {
              <section class="card schedule" aria-labelledby="schedule">
                <h2 id="schedule">
                  Cronograma: {{ plan.principalAmount | money: currencyOf(plan) }} en
                  {{ plan.installmentsCount }}
                  {{ plan.installmentsCount === 1 ? 'cuota' : 'cuotas' }}
                </h2>
                @if (plan.status === 'ACTIVE') {
                  <p class="hint">
                    Falta pagar {{ plan.pendingPrincipal | money: currencyOf(plan) }} de la compra,
                    sin contar intereses.
                  </p>
                }
                <ul class="rows">
                  @for (one of plan.installments; track one.number) {
                    <li>
                      <div>
                        <p>
                          {{ one.number }} · {{ short(one.dueDate) }}
                          @if (one.status === 'PAID') {
                            <span class="tag">Pagada</span>
                          } @else if (one.dueDate < today()) {
                            <span class="tag late">Vencida</span>
                          } @else {
                            <span class="tag quiet">Pendiente</span>
                          }
                        </p>
                        @if (one.actualAmount && one.actualAmount !== one.estimatedAmount) {
                          <p class="hint">
                            Estimado
                            {{
                              one.estimatedAmount
                                | money: currencyOf(plan) : { symbol: currencyOf(plan) !== base() }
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
                            [attr.aria-label]="'Marcar pagada la cuota ' + one.number"
                            (click)="mark(plan, one)"
                          >
                            Marcar pagada
                          </button>
                        } @else {
                          <button
                            type="button"
                            class="btn"
                            [attr.aria-label]="'Marcar pendiente la cuota ' + one.number"
                            (click)="undo(plan, one)"
                          >
                            Marcar pendiente
                          </button>
                        }
                      }
                    </li>
                  }
                </ul>
                @if (active.canEdit() && paid(plan) === 0) {
                  <button type="button" class="btn btn-danger" (click)="remove(plan)">
                    Eliminar plan
                  </button>
                }
              </section>
            }
          }
        </div>
        <section class="notice" aria-labelledby="how">
          <h2 id="how">Cómo se registra</h2>
          <p>
            La compra se anota una vez, el día que la haces, y sube lo que debes en la tarjeta. El
            banco te cobra la tarjeta entera, con las cuotas dentro: págala en Cuentas y elige qué
            cuotas entran en ese pago. Aquí solo ves cómo van; marcar una a mano no mueve dinero.
            @if (countsOnPayment()) {
              En tus egresos del mes cuenta el pago de la tarjeta, no la compra ni cada cuota.
            } @else {
              En tus egresos cuenta la compra entera, el día que la haces; ni el pago ni las cuotas
              se suman otra vez.
            }
          </p>
          <a class="link" routerLink="/accounts">Pagar la tarjeta en Cuentas</a>
        </section>
      }
    }
  `,
  styleUrl: './installments-page.scss',
})
export class InstallmentsPage {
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
      figure('Debes en tarjetas', debts),
      {
        ...figure(
          'En cuotas',
          this.plans().map((plan) => ({
            amount: plan.pendingPrincipal,
            currency: this.currencyOf(plan),
          })),
        ),
        note: 'Lo que falta de estas compras.',
      },
      {
        ...figure(
          'Fuera de cuotas',
          debts.map(({ id, currency, amount }) => ({
            currency,
            amount: Math.max(0, amount - pending(id)),
          })),
        ),
        note: 'Tus demás compras con tarjeta.',
      },
      {
        ...figure('Por pagar este mes (aprox.)', month),
        tone: month.length > 0 ? 'expense' : undefined,
        note: due.some(({ overdue }) => overdue) ? 'Incluye cuotas vencidas.' : undefined,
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
        heading: '¿Volver a pendiente?',
        message: `La cuota ${number} de «${plan.description}» deja de estar pagada. El pago de la tarjeta, si lo anotaste, no cambia. Si se sumó un interés, se quita.`,
        action: 'Volver a pendiente',
        run: async () => {
          await firstValueFrom(
            this.api.invoke(markInstallment, { planId: plan.id, number, body: { paid: false } }),
          );
          this.toaster.show('La cuota vuelve a estar pendiente.');
          this.transactions.notify();
        },
      });
      return;
    }
    // Una cuota de antes: se pagaba por separado, con su propio movimiento
    askToConfirm(this.dialog, {
      heading: '¿Deshacer este pago?',
      message: `La cuota ${number} de «${plan.description}» vuelve a estar pendiente, y el dinero, a tu cuenta. Si se anotó un interés, también se borra.`,
      action: 'Deshacer pago',
      run: async () => {
        // Sin «Deshacer» en el aviso: el servidor no deja recuperar el pago de una cuota; se vuelve a pagar
        await firstValueFrom(
          this.api.invoke(deleteTransaction, { transactionId: paymentTransactionId }),
        );
        this.toaster.show('Pago deshecho.');
        this.transactions.notify();
      },
    });
  }

  protected remove({ id, description }: InstallmentPlan): void {
    askToConfirm(this.dialog, {
      heading: '¿Eliminar este plan?',
      message: `Se borra el cronograma de «${description}». La compra, si la anotaste, se conserva: para borrarla también, búscala en Semana.`,
      action: 'Eliminar plan',
      run: async () => {
        await firstValueFrom(this.api.invoke(deletePlan, { planId: id }));
        this.toaster.show('Plan eliminado.');
        this.transactions.notify();
      },
    });
  }
}
