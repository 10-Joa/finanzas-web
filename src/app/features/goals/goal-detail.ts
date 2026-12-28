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
import { Value, texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    contributions: 'Aportes',
    simulator: 'Simulador',
    profileAndExpenses: 'Ficha y gastos',
    allGoals: '‹ Todas las metas',
    savedIn: (name: Value) => `Se guarda en ${name} ›`,
    addContribution: '+ Agregar aporte',
    withdraw: 'Retirar',
    editGoal: 'Editar meta',
    deleteIt: 'Eliminar',
    youDidItWhenYou:
      '¡Lo lograste! Cuando uses el dinero, anótalo con «Retirar»: seguirá como lograda.',
    view: 'Ver',
    markAsAchieved: 'Marcar como lograda',
    goalAchieved: '¡Meta lograda!',
    resume: 'Reanudar',
    goalActiveAgain: 'Meta en marcha otra vez.',
    reopen: 'Reabrir',
    goalReopened: 'Meta reabierta.',
    saved: 'Ahorrado',
    ofYourGoal: (progressPct: Value) => `El ${progressPct} % de tu meta.`,
    goal: 'Meta',
    noAmount: 'Sin monto',
    theSumOfItsExpenses: 'La suma de sus gastos.',
    setAnAmount: 'Poner un monto',
    left: 'Falta',
    inExpensesAndUnassigned: (items: Value, items2: Value) =>
      `${items} en gastos y ${items2} sin repartir.`,
    yourExpensesAddUpTo: (items: Value, targetAmount: Value, targetAmount2: Value) =>
      `Tus gastos suman ${items}: ${targetAmount} más que tu meta de ${targetAmount2}. Sube el monto de la meta o ajusta los gastos.`,
    yourDateWas: (date: Value) => `Tu fecha era ${date}.`,
    yourDateIsThisMonth: (date: Value) => `Tu fecha es este mes: ${date}.`,
    leftUntil: (months: Value, date: Value) => `Quedan ${months} hasta ${date}.`,
    youdGetThereIn: 'Llegarías en',
    notKnownYet: 'Aún no se sabe',
    moreThan100Years: 'Más de 100 años',
    withTheAMonthYou: (monthly: Value) => `Con los ${monthly} al mes que planeas.`,
    withYourAverageOfA: (monthly: Value) => `Con tu promedio de ${monthly} al mes.`,
    chooseHowMuchYouPlan: 'Elige cuánto planeas aportar al mes.',
    tryOtherAmounts: 'Probar otros montos',
    yourDateHasPassedAnd: (date: Value, remaining: Value) =>
      `Tu fecha, ${date}, ya pasó y faltan ${remaining}. Elige otra fecha en «Editar meta».`,
    toGetThereInYou: (date: Value, requiredMonthly: Value) =>
      `Para llegar en ${date} necesitas aportar ${requiredMonthly} al mes`,
    butYouPlan: (need: Value, plannedMonthly: Value) => `${need}, pero planeas ${plannedMonthly}.`,
    yourAverageForTheLast: (averageMonthly: Value) =>
      `tu promedio de los últimos 6 meses es ${averageMonthly}`,
    youreOnTrackAnd: (need: Value, average: Value) => `Vas a tiempo. ${need} y ${average}.`,
    deleteThisGoal: '¿Eliminar esta meta?',
    isDeletedWithItsContributions: (name: Value, part: Value) =>
      `Se elimina «${name}» con sus aportes, gastos y lugares. No se puede deshacer.${part}`,
    deleteGoal: 'Eliminar meta',
    goalDeleted: 'Meta eliminada.',
    andYouPlan: (need: Value, planned: Value) => `${need} y planeas ${planned}. Te alcanza.`,
    needBut: (need: Value, average: Value) => `${need}, pero ${average}.`,
    theMoneyIsntLost: (saved: Value) =>
      ` Los ${saved} no se pierden: el dinero que moviste sigue en tu cuenta.`,
  },
  en: {
    contributions: 'Contributions',
    simulator: 'Simulator',
    profileAndExpenses: 'Details and expenses',
    allGoals: '‹ All goals',
    savedIn: (name: Value) => `Saved in ${name} ›`,
    addContribution: '+ Add contribution',
    withdraw: 'Withdraw',
    editGoal: 'Edit goal',
    deleteIt: 'Delete',
    youDidItWhenYou:
      'You did it! When you spend the money, record it with “Withdraw”. The goal stays achieved.',
    view: 'View',
    markAsAchieved: 'Mark as achieved',
    goalAchieved: 'Goal achieved!',
    resume: 'Resume',
    goalActiveAgain: 'Goal resumed.',
    reopen: 'Reopen',
    goalReopened: 'Goal reopened.',
    saved: 'Saved',
    ofYourGoal: (progressPct: Value) => `${progressPct}% of your goal.`,
    goal: 'Goal',
    noAmount: 'No amount',
    theSumOfItsExpenses: 'The total of its expenses.',
    setAnAmount: 'Set an amount',
    left: 'Left to save',
    inExpensesAndUnassigned: (items: Value, items2: Value) =>
      `${items} in expenses and ${items2} not assigned.`,
    yourExpensesAddUpTo: (items: Value, targetAmount: Value, targetAmount2: Value) =>
      `Your expenses add up to ${items}, ${targetAmount} over your ${targetAmount2} goal. Raise the goal or adjust the expenses.`,
    yourDateWas: (date: Value) => `Your target date was ${date}.`,
    yourDateIsThisMonth: (date: Value) => `Your target date is this month: ${date}.`,
    leftUntil: (months: Value, date: Value) => `${months} left until ${date}.`,
    youdGetThereIn: 'You’ll get there in',
    notKnownYet: 'Not known yet',
    moreThan100Years: 'More than 100 years',
    withTheAMonthYou: (monthly: Value) => `With the ${monthly} a month you’re planning.`,
    withYourAverageOfA: (monthly: Value) => `At your average of ${monthly} a month.`,
    chooseHowMuchYouPlan: 'Choose how much you plan to save each month.',
    tryOtherAmounts: 'Try other amounts',
    yourDateHasPassedAnd: (date: Value, remaining: Value) =>
      `Your target date, ${date}, has passed and you still need ${remaining}. Pick a new date in “Edit goal”.`,
    toGetThereInYou: (date: Value, requiredMonthly: Value) =>
      `To get there by ${date}, you need to save ${requiredMonthly} a month`,
    butYouPlan: (need: Value, plannedMonthly: Value) =>
      `${need}, but you’re planning ${plannedMonthly}.`,
    yourAverageForTheLast: (averageMonthly: Value) => `your 6-month average is ${averageMonthly}`,
    youreOnTrackAnd: (need: Value, average: Value) => `You’re on track. ${need}, and ${average}.`,
    deleteThisGoal: 'Delete this goal?',
    isDeletedWithItsContributions: (name: Value, part: Value) =>
      `“${name}” will be deleted along with its contributions, expenses and places. This can’t be undone.${part}`,
    deleteGoal: 'Delete goal',
    goalDeleted: 'Goal deleted.',
    andYouPlan: (need: Value, planned: Value) =>
      `${need}, and you’re planning ${planned}. You’ll make it.`,
    needBut: (need: Value, average: Value) => `${need}, but ${average}.`,
    theMoneyIsntLost: (saved: Value) =>
      ` You won’t lose the ${saved}: the money you moved is still in your account.`,
  },
});

type View = 'contributions' | 'simulator' | 'profile';
const VIEWS: { value: View; label: string }[] = [
  { value: 'contributions', label: TEXT.contributions },
  { value: 'simulator', label: TEXT.simulator },
  { value: 'profile', label: TEXT.profileAndExpenses },
];

/** Una meta: cuánto llevas, cuándo llegarías, sus aportes y su ficha. */
@Component({
  selector: 'app-goal-detail',
  imports: [Figures, GoalContributions, GoalProfile, GoalSimulator, GoalTag, LoadState, RouterLink],
  template: `
    <a class="link back" [routerLink]="[]" [queryParams]="{}">{{ t.allGoals }}</a>
    <header>
      <div>
        <h2>{{ goal().name }} <app-goal-tag [status]="status()" /></h2>
        @if (subtitle()) {
          <p class="hint">{{ subtitle() }}</p>
        }
        @if (account(); as one) {
          <a class="link" [routerLink]="['/accounts', one.id]">{{ t.savedIn(one.name) }}</a>
        }
      </div>
      @if (active.canEdit()) {
        <div class="buttons">
          @if (!closed()) {
            <button type="button" class="btn btn-primary" (click)="contribute()">
              {{ t.addContribution }}
            </button>
          }
          @if (goal().saved > 0) {
            <button type="button" class="btn" (click)="contribute(true)">{{ t.withdraw }}</button>
          }
          <button type="button" class="btn" (click)="edit()">{{ t.editGoal }}</button>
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
          <button type="button" class="btn btn-danger" (click)="remove()">{{ t.deleteIt }}</button>
        </div>
      }
    </header>
    @if (status() === 'ACHIEVED') {
      <p class="notice">
        {{ t.youDidItWhenYou }}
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
      <legend>{{ t.view }}</legend>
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
  protected readonly t = TEXT;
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
          return { status: 'ACHIEVED', label: TEXT.markAsAchieved, done: TEXT.goalAchieved };
        case 'PAUSED':
          return { status: 'ACTIVE', label: TEXT.resume, done: TEXT.goalActiveAgain };
        case 'IDEA':
          return null;
        default:
          return detectedStatus(this.goal()) === 'ACHIEVED' && this.status() === 'ACHIEVED'
            ? null
            : { status: 'ACTIVE', label: TEXT.reopen, done: TEXT.goalReopened };
      }
    },
  );

  protected readonly figures = computed((): Figure[] => {
    const goal = this.goal();
    const { saved, targetAmount, targetFromItems, remaining = 0, progressPct = 0 } = goal;
    const open = !this.closed();
    return [
      {
        label: TEXT.saved,
        value: this.money(saved),
        tone: 'income',
        bar: targetAmount
          ? {
              filled: Math.min(100, progressPct),
              level: 'low',
              label: TEXT.ofYourGoal(progressPct),
            }
          : undefined,
      },
      {
        label: TEXT.goal,
        value: targetAmount ? this.money(targetAmount) : TEXT.noAmount,
        note: targetFromItems ? TEXT.theSumOfItsExpenses : this.shared(),
        action:
          targetAmount || !this.active.canEdit()
            ? undefined
            : { label: TEXT.setAnAmount, run: () => this.edit() },
      },
      ...(targetAmount && open
        ? [
            {
              label: TEXT.left,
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
      ? TEXT.inExpensesAndUnassigned(this.money(items), this.money(targetAmount - items))
      : undefined;
  });
  protected readonly excess = computed(() => {
    const { targetAmount, targetFromItems } = this.goal();
    const items = this.data.hasValue() ? itemsTotal(this.data.value().items) : 0;
    return targetAmount && !targetFromItems && items > targetAmount
      ? TEXT.yourExpensesAddUpTo(
          this.money(items),
          this.money(items - targetAmount),
          this.money(targetAmount),
        )
      : null;
  });

  /** Cuánto queda hasta la fecha que puso. */
  private countdown(): string | undefined {
    const goal = this.goal();
    if (!goal.targetDate) {
      return undefined;
    }
    const months = monthsUntil(goal.targetDate, this.today());
    const date = dateOf(goal) ?? '';
    return months < 0
      ? TEXT.yourDateWas(date)
      : months === 0
        ? TEXT.yourDateIsThisMonth(date)
        : TEXT.leftUntil(duration(months), date);
  }

  private arrival(): Figure {
    const { estimatedDate, averageMonthly } = this.progress();
    const { plannedMonthly } = this.goal();
    const monthly = plannedMonthly ?? (this.rhythm() ? averageMonthly : 0);
    return {
      label: TEXT.youdGetThereIn,
      value:
        monthly <= 0
          ? TEXT.notKnownYet
          : estimatedDate
            ? formatDate(estimatedDate, 'month')
            : TEXT.moreThan100Years,
      note:
        monthly > 0
          ? plannedMonthly
            ? TEXT.withTheAMonthYou(this.money(monthly))
            : TEXT.withYourAverageOfA(this.money(monthly))
          : TEXT.chooseHowMuchYouPlan,
      action: { label: TEXT.tryOtherAmounts, run: () => this.view.set('simulator') },
    };
  }

  /** Si con lo que aporta llega a la fecha que puso. En rojo solo si ya aporta y no le alcanza. */
  protected readonly pace = computed(() => {
    const goal = this.goal();
    const { requiredMonthly, onTrack, averageMonthly } = this.progress();
    if (this.status() !== 'ACTIVE' || !goal.targetDate || !requiredMonthly) {
      return null;
    }
    const date = dateOf(goal) ?? '';
    const months = monthsUntil(goal.targetDate, this.today());
    if (months < 0) {
      return {
        late: true,
        says: TEXT.yourDateHasPassedAnd(date, this.money(goal.remaining ?? 0)),
      };
    }
    const need = TEXT.toGetThereInYou(date, this.money(requiredMonthly));
    if (!this.rhythm()) {
      const { plannedMonthly } = goal;
      return !plannedMonthly
        ? { late: false, says: `${need}.` }
        : plannedMonthly >= requiredMonthly
          ? { late: false, says: TEXT.andYouPlan(need, this.money(plannedMonthly)) }
          : { late: true, says: TEXT.butYouPlan(need, this.money(plannedMonthly)) };
    }
    const average = TEXT.yourAverageForTheLast(this.money(averageMonthly));
    return onTrack
      ? { late: false, says: TEXT.youreOnTrackAnd(need, average) }
      : { late: true, says: TEXT.needBut(need, average) };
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
      heading: TEXT.deleteThisGoal,
      message: TEXT.isDeletedWithItsContributions(
        name,
        saved > 0 ? TEXT.theMoneyIsntLost(this.money(saved)) : '',
      ),
      action: TEXT.deleteGoal,
      run: async () => {
        await firstValueFrom(this.api.invoke(deleteGoal, { goalId: id }));
        this.toaster.show(TEXT.goalDeleted);
        this.removed.emit();
        this.transactions.notify();
      },
    });
  }
}
