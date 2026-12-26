import { Dialog } from '@angular/cdk/dialog';
import {
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  resource,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiError } from '../../core/http/api-error';
import { Catalog } from '../../core/transactions/catalog';
import { Transactions } from '../../core/transactions/transactions';
import { ActiveWorkspace } from '../../core/workspace/active-workspace';
import { Api } from '../../shared/api/api';
import {
  deleteGoal,
  listContributions,
  listGoalItems,
  listPlaces,
  updateGoal,
} from '../../shared/api/functions';
import { Goal, GoalProgress, GoalStatus } from '../../shared/api/models';
import { formatDate, todayIn } from '../../shared/format/dates';
import { formatMoney } from '../../shared/format/money';
import { askToConfirm } from '../../shared/ui/confirm-dialog';
import { openForm } from '../../shared/ui/dialog-frame';
import { Figure, Figures } from '../../shared/ui/figures';
import { LoadState } from '../../shared/ui/load-state';
import { Toaster } from '../../shared/ui/toast';
import { ContributionDialog, ContributionDialogData } from './contribution-dialog';
import {
  dateOf,
  detectedStatus,
  duration,
  hasRhythm,
  itemsTotal,
  monthsUntil,
  statusOf,
  toInput,
} from './goal';
import { GoalContributions } from './goal-contributions';
import { openGoal } from './goal-dialog';
import { GoalProfile } from './goal-profile';
import { GoalSimulator } from './goal-simulator';
import { GoalTag } from './goal-tag';

type View = 'contributions' | 'simulator' | 'profile';
const VIEWS: { value: View; label: string }[] = [
  { value: 'contributions', label: 'Aportes' },
  { value: 'simulator', label: 'Simulador' },
  { value: 'profile', label: 'Ficha y gastos' },
];

/** Una meta: cuánto llevas, cuándo llegarías, sus aportes y su ficha. */
@Component({
  selector: 'app-goal-detail',
  imports: [Figures, GoalContributions, GoalProfile, GoalSimulator, GoalTag, LoadState, RouterLink],
  template: `
    <a class="link back" [routerLink]="[]" [queryParams]="{}">‹ Todas las metas</a>
    <header>
      <div>
        <h2>{{ goal().name }} <app-goal-tag [status]="status()" /></h2>
        @if (subtitle()) {
          <p class="hint">{{ subtitle() }}</p>
        }
        @if (account(); as one) {
          <a class="link" [routerLink]="['/accounts', one.id]">Se guarda en {{ one.name }} ›</a>
        }
      </div>
      @if (active.canEdit()) {
        <div class="buttons">
          @if (!closed()) {
            <button type="button" class="btn btn-primary" (click)="contribute()">
              + Agregar aporte
            </button>
          }
          @if (goal().saved > 0) {
            <button type="button" class="btn" (click)="contribute(true)">Retirar</button>
          }
          <button type="button" class="btn" (click)="edit()">Editar meta</button>
          @if (change(); as next) {
            <button
              type="button"
              class="btn"
              [attr.aria-disabled]="changing() || null"
              (click)="setStatus(next.status, next.done)"
            >
              {{ next.label }}
            </button>
          }
          <button type="button" class="btn btn-danger" (click)="remove()">Eliminar</button>
        </div>
      }
    </header>
    @if (status() === 'ACHIEVED') {
      <p class="notice">
        ¡Lo lograste! Cuando uses el dinero, anótalo con «Retirar»: seguirá como lograda.
      </p>
    }
    <app-figures [class.four]="figures().length === 4" [items]="figures()" />
    @if (pace(); as text) {
      <p class="notice" [class.warning]="text.late">{{ text.says }}</p>
    }
    @if (excess(); as text) {
      <p class="notice warning">{{ text }}</p>
    }
    <fieldset class="segmented">
      <legend>Ver</legend>
      @for (option of VIEWS; track option.value) {
        <label>
          <input
            type="radio"
            name="goal-view"
            [checked]="view() === option.value"
            (change)="view.set(option.value)"
          />
          <span>{{ option.label }}</span>
        </label>
      }
    </fieldset>
    <app-load-state [of]="data" />
    @if (data.hasValue()) {
      @switch (view()) {
        @case ('contributions') {
          <app-goal-contributions
            [goal]="goal()"
            [catalog]="catalog()"
            [contributions]="data.value().contributions"
          />
        }
        @case ('simulator') {
          <app-goal-simulator
            [goal]="goal()"
            [progress]="progress()"
            [rhythm]="rhythm()"
            (wantsTarget)="edit()"
          />
        }
        @case ('profile') {
          <app-goal-profile
            [goal]="goal()"
            [items]="data.value().items"
            [places]="data.value().places"
          />
        }
      }
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--space-4);
    }
    .back {
      justify-self: start;

      @media (width >= 1024px) {
        display: none;
      }
    }
    /* Al lado de la lista hay menos ancho: los importes no deben partirse */
    app-figures {
      --figure-size: var(--text-h1);
    }
    .four {
      @media (width < 1280px) {
        --figure-columns: 2;
      }
    }
    header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-3);

      > :first-child {
        flex: 1 1 12rem;
        min-inline-size: 0;
        overflow-wrap: anywhere;
      }
    }
    h2 {
      font-size: var(--text-h1);
    }
    /* Con todo cargado no debe dejar un hueco */
    app-load-state:empty {
      display: none;
    }
    .notice {
      margin: 0;
    }
    .buttons {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
    }
    .segmented span {
      font-weight: 600;
    }
  `,
})
export class GoalDetail {
  private readonly api = inject(Api);
  private readonly dialog = inject(Dialog);
  private readonly toaster = inject(Toaster);
  private readonly transactions = inject(Transactions);
  protected readonly active = inject(ActiveWorkspace);
  readonly goal = input.required<Goal>();
  readonly progress = input.required<GoalProgress>();
  readonly catalog = input.required<Catalog>();
  readonly goals = input.required<readonly Goal[]>();
  readonly removed = output();

  protected readonly VIEWS = VIEWS;
  private readonly goalId = computed(() => this.goal().id);
  /** Al cambiar de meta se vuelve a los aportes. */
  protected readonly view = linkedSignal<string, View>({
    source: this.goalId,
    computation: () => 'contributions',
  });
  protected readonly status = computed(() => statusOf(this.goal()));
  protected readonly closed = computed(() => ['ACHIEVED', 'CANCELLED'].includes(this.status()));
  private readonly today = computed(() => todayIn(this.active.workspace()?.timezone ?? 'UTC'));
  protected readonly changing = signal(false);

  protected readonly data = resource({
    params: () => this.goalId(),
    loader: async ({ params: goalId }) => {
      const [contributions, items, places] = await Promise.all([
        firstValueFrom(this.api.invoke(listContributions, { goalId })),
        firstValueFrom(this.api.invoke(listGoalItems, { goalId })),
        firstValueFrom(this.api.invoke(listPlaces, { goalId })),
      ]);
      return { contributions, items, places };
    },
  });

  protected readonly subtitle = computed(() => {
    const { destination, durationLabel } = this.goal();
    return [destination, durationLabel].filter(Boolean).join(' · ');
  });
  /** La cuenta donde se guarda: ahí se ven todos sus movimientos. */
  protected readonly account = computed(() => {
    const id = this.goal().linkedAccountId;
    const name = id && this.catalog().names.get(id);
    return name ? { id, name } : null;
  });
  protected readonly rhythm = computed(
    () => this.data.hasValue() && hasRhythm(this.data.value().contributions, this.today()),
  );
  /** Lo que se hace con ella según cómo va. Lograda porque ya está todo: no se reabre cambiando el estado. */
  protected readonly change = computed(
    (): { status: GoalStatus; label: string; done: string } | null => {
      switch (this.status()) {
        case 'ACTIVE':
          return { status: 'ACHIEVED', label: 'Marcar como lograda', done: '¡Meta lograda!' };
        case 'PAUSED':
          return { status: 'ACTIVE', label: 'Reanudar', done: 'Meta en marcha otra vez.' };
        case 'IDEA':
          return null;
        default:
          return detectedStatus(this.goal()) === 'ACHIEVED' && this.status() === 'ACHIEVED'
            ? null
            : { status: 'ACTIVE', label: 'Reabrir', done: 'Meta reabierta.' };
      }
    },
  );

  protected readonly figures = computed((): Figure[] => {
    const goal = this.goal();
    const { saved, targetAmount, targetFromItems, remaining = 0, progressPct = 0 } = goal;
    const open = !this.closed();
    return [
      {
        label: 'Ahorrado',
        value: this.money(saved),
        tone: 'income',
        bar: targetAmount
          ? {
              filled: Math.min(100, progressPct),
              level: 'low',
              label: `El ${progressPct} % de tu meta.`,
            }
          : undefined,
      },
      {
        label: 'Meta',
        value: targetAmount ? this.money(targetAmount) : 'Sin monto',
        note: targetFromItems ? 'La suma de sus gastos.' : this.shared(),
        action:
          targetAmount || !this.active.canEdit()
            ? undefined
            : { label: 'Poner un monto', run: () => this.edit() },
      },
      ...(targetAmount && open
        ? [
            {
              label: 'Falta',
              value: this.money(remaining),
              note: this.countdown(),
            },
            this.arrival(),
          ]
        : []),
    ];
  });

  /** Cuánto del monto ya tiene en qué irse. Las mismas cifras de la ficha. */
  private readonly shared = computed(() => {
    const { targetAmount } = this.goal();
    const items = this.data.hasValue() ? itemsTotal(this.data.value().items) : 0;
    return targetAmount && items > 0 && items <= targetAmount
      ? `${this.money(items)} en gastos y ${this.money(targetAmount - items)} sin repartir.`
      : undefined;
  });
  protected readonly excess = computed(() => {
    const { targetAmount, targetFromItems } = this.goal();
    const items = this.data.hasValue() ? itemsTotal(this.data.value().items) : 0;
    return targetAmount && !targetFromItems && items > targetAmount
      ? `Tus gastos suman ${this.money(items)}: ${this.money(items - targetAmount)} más que tu meta de ${this.money(targetAmount)}. Sube el monto de la meta o ajusta los gastos.`
      : null;
  });

  /** Cuánto queda hasta la fecha que puso. */
  private countdown(): string | undefined {
    const goal = this.goal();
    if (!goal.targetDate) {
      return undefined;
    }
    const months = monthsUntil(goal.targetDate, this.today());
    const date = dateOf(goal);
    return months < 0
      ? `Tu fecha era ${date}.`
      : months === 0
        ? `Tu fecha es este mes: ${date}.`
        : `Quedan ${duration(months)} hasta ${date}.`;
  }

  private arrival(): Figure {
    const { estimatedDate, averageMonthly } = this.progress();
    const { plannedMonthly } = this.goal();
    const monthly = plannedMonthly ?? (this.rhythm() ? averageMonthly : 0);
    return {
      label: 'Llegarías en',
      value:
        monthly <= 0
          ? 'Aún no se sabe'
          : estimatedDate
            ? formatDate(estimatedDate, 'month')
            : 'Más de 100 años',
      note:
        monthly > 0
          ? plannedMonthly
            ? `Con los ${this.money(monthly)} al mes que planeas.`
            : `Con tu promedio de ${this.money(monthly)} al mes.`
          : 'Elige cuánto planeas aportar al mes.',
      action: { label: 'Probar otros montos', run: () => this.view.set('simulator') },
    };
  }

  /** Si con lo que aporta llega a la fecha que puso. En rojo solo si ya aporta y no le alcanza. */
  protected readonly pace = computed(() => {
    const goal = this.goal();
    const { requiredMonthly, onTrack, averageMonthly } = this.progress();
    if (this.status() !== 'ACTIVE' || !goal.targetDate || !requiredMonthly) {
      return null;
    }
    const date = dateOf(goal);
    const months = monthsUntil(goal.targetDate, this.today());
    if (months < 0) {
      return {
        late: true,
        says: `Tu fecha, ${date}, ya pasó y faltan ${this.money(goal.remaining ?? 0)}. Elige otra fecha en «Editar meta».`,
      };
    }
    const need = `Para llegar en ${date} necesitas aportar ${this.money(requiredMonthly)} al mes`;
    if (!this.rhythm()) {
      const { plannedMonthly } = goal;
      return !plannedMonthly
        ? { late: false, says: `${need}.` }
        : plannedMonthly >= requiredMonthly
          ? { late: false, says: `${need} y planeas ${this.money(plannedMonthly)}. Te alcanza.` }
          : { late: true, says: `${need}, pero planeas ${this.money(plannedMonthly)}.` };
    }
    const average = `tu promedio de los últimos 6 meses es ${this.money(averageMonthly)}`;
    return onTrack
      ? { late: false, says: `Vas a tiempo. ${need} y ${average}.` }
      : { late: true, says: `${need}, pero ${average}.` };
  });

  constructor() {
    this.transactions.onChange(() => this.data.reload());
  }

  private money(amount: number): string {
    return formatMoney(amount, this.goal().currency);
  }

  protected edit(): void {
    openGoal(this.dialog, { catalog: this.catalog(), goals: this.goals(), goal: this.goal() });
  }

  protected contribute(withdraw = false): void {
    const data: ContributionDialogData = { goal: this.goal(), catalog: this.catalog(), withdraw };
    openForm<boolean>(this.dialog, ContributionDialog, data).closed.subscribe((saved) => {
      if (saved) {
        this.view.set('contributions');
      }
    });
  }

  protected async setStatus(status: GoalStatus, done: string): Promise<void> {
    if (this.changing()) {
      return;
    }
    this.changing.set(true);
    try {
      const body = toInput(this.goal(), { status });
      await firstValueFrom(this.api.invoke(updateGoal, { goalId: this.goalId(), body }));
      this.toaster.show(done);
      this.transactions.notify();
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      this.toaster.show(error.message);
    } finally {
      this.changing.set(false);
    }
  }

  protected remove(): void {
    const { id, name, saved } = this.goal();
    askToConfirm(this.dialog, {
      heading: '¿Eliminar esta meta?',
      message: `Se elimina «${name}» con sus aportes, gastos y lugares. No se puede deshacer.${
        saved > 0
          ? ` Los ${this.money(saved)} no se pierden: el dinero que moviste sigue en tu cuenta.`
          : ''
      }`,
      action: 'Eliminar meta',
      run: async () => {
        await firstValueFrom(this.api.invoke(deleteGoal, { goalId: id }));
        this.toaster.show('Meta eliminada.');
        this.removed.emit();
        this.transactions.notify();
      },
    });
  }
}
