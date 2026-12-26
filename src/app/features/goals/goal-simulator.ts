import { HttpContext } from '@angular/common/http';
import {
  Component,
  Resource,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  resource,
  signal,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiError } from '../../core/http/api-error';
import { SILENT } from '../../core/http/loading.interceptor';
import { Transactions } from '../../core/transactions/transactions';
import { ActiveWorkspace } from '../../core/workspace/active-workspace';
import { Api } from '../../shared/api/api';
import { goalProjection, goalTermOptions, updateGoal } from '../../shared/api/functions';
import { Goal, GoalProgress, GoalProjection, TermOption } from '../../shared/api/models';
import { parseAmount } from '../../shared/format/amounts';
import { formatDate } from '../../shared/format/dates';
import { formatMoney } from '../../shared/format/money';
import { LoadState } from '../../shared/ui/load-state';
import { Toaster } from '../../shared/ui/toast';
import { dateOf, duration, slider, toInput } from './goal';

/** Lo que se espera a que se deje de mover antes de preguntar al servidor. */
const PAUSE = 300;

/** Qué pasa si se aporta más o menos, y cuánto haría falta para cada plazo. */
@Component({
  selector: 'app-goal-simulator',
  imports: [LoadState],
  template: `
    @if (!goal().targetAmount) {
      <section class="card">
        <h3>Simulador</h3>
        <p class="hint">Ponle un monto a tu meta y te diré cuándo llegarías aportando cada mes.</p>
        @if (active.canEdit()) {
          <button type="button" class="btn" (click)="wantsTarget.emit()">Poner un monto</button>
        }
      </section>
    } @else if (goal().remaining === 0) {
      <p class="notice">Ya juntaste todo: no hace falta calcular nada más.</p>
    } @else {
      <section class="card" aria-labelledby="simulator">
        <h3 id="simulator">Simulador</h3>
        <p class="hint">Mueve la barra para ver cuándo llegarías. No cambia nada de tu meta.</p>
        <label for="monthly">
          Si aporto al mes <strong>{{ money(monthly()) }}</strong>
        </label>
        <input
          id="monthly"
          type="range"
          [min]="range().step"
          [max]="range().max"
          [step]="range().step"
          [value]="monthly()"
          [attr.aria-valuetext]="money(monthly()) + ' al mes'"
          (input)="monthly.set(+bar.value)"
          #bar
        />
        <app-load-state [of]="simulated" />
        <dl aria-live="polite">
          @for (row of rows(); track row.label) {
            <div>
              <dt>{{ row.label }}</dt>
              <dd>{{ row.value }}</dd>
            </div>
          }
        </dl>
        @if (active.canEdit() && monthly() !== goal().plannedMonthly) {
          <button
            type="button"
            class="btn"
            [attr.aria-disabled]="saving() || null"
            (click)="plan()"
          >
            Planear {{ money(monthly()) }} al mes
          </button>
        }
      </section>
      <section class="card" aria-labelledby="terms">
        <div class="head">
          <h3 id="terms">¿En cuánto tiempo la quieres?</h3>
          <label>
            Otro plazo (años)
            <input
              class="control"
              inputmode="decimal"
              autocomplete="off"
              placeholder="Ej.: 4"
              [value]="years()"
              (input)="years.set(box.value)"
              [attr.aria-invalid]="invalid() || null"
              #box
            />
          </label>
        </div>
        <p class="hint">
          Faltan {{ money(goal().remaining ?? 0) }}. Esto tendrías que aportar cada mes:
        </p>
        <p class="wrong" role="alert">{{ invalid() ? 'Escribe los años, de 0.1 a 100.' : '' }}</p>
        <app-load-state [of]="terms" />
        <ul class="terms">
          @for (term of options(); track term.years) {
            <li [class.chosen]="term.chosen">
              <span>{{ term.label }}</span>
              <strong>{{ term.amount }}</strong>
              <span class="hint">{{ term.reachable ? '✓ Te alcanza' : 'al mes' }}</span>
            </li>
          }
        </ul>
        <p class="hint">{{ reach() }}</p>
      </section>
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--space-4);
    }
    h3 {
      margin: 0;
      font-size: var(--text-h2);
    }
    .notice {
      margin: 0;
    }
    label[for='monthly'] {
      display: block;
      margin-block-start: var(--space-3);

      strong {
        font-size: var(--text-h1);
      }
    }
    input[type='range'] {
      inline-size: 100%;
      min-block-size: var(--touch);
      margin: 0;
      accent-color: var(--color-primary);
      cursor: pointer;
    }
    dl {
      margin: 0 0 var(--space-3);

      div {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        gap: var(--space-1) var(--space-3);
        padding-block: var(--space-3);
        border-block-start: 1px solid var(--color-border);
      }
      dd {
        margin: 0;
        font-weight: 700;
      }
    }
    .head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-2) var(--space-4);

      label {
        display: flex;
        align-items: center;
        gap: var(--space-2);
        color: var(--color-text-muted);
      }
      .control {
        inline-size: 6rem;
      }
    }
    .wrong {
      color: var(--color-danger);
      font-size: var(--text-sm);
    }
    .terms {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(8rem, 1fr));
      gap: var(--space-2);
      margin-block: var(--space-3);
      list-style: none;

      li {
        display: grid;
        justify-items: center;
        padding: var(--space-3) var(--space-1);
        border: 1px solid var(--color-border);
        border-radius: var(--radius-control);
      }
      .chosen {
        border-color: var(--color-primary);
        box-shadow: inset 0 0 0 1px var(--color-primary);
      }
    }
    strong,
    dd {
      font-variant-numeric: tabular-nums;
    }
  `,
})
export class GoalSimulator {
  private readonly api = inject(Api);
  private readonly toaster = inject(Toaster);
  private readonly transactions = inject(Transactions);
  protected readonly active = inject(ActiveWorkspace);
  readonly goal = input.required<Goal>();
  readonly progress = input.required<GoalProgress>();
  /** Si su promedio ya dice algo: con pocos meses de aportes no. */
  readonly rhythm = input(false);
  readonly wantsTarget = output();

  /** Se empieza por lo que ya planea, lo que aporta o lo que le haría falta. */
  private readonly start = computed(() => {
    const { plannedMonthly, remaining = 0 } = this.goal();
    const { averageMonthly, requiredMonthly } = this.progress();
    return plannedMonthly ?? (this.rhythm() ? averageMonthly : (requiredMonthly ?? remaining / 24));
  });
  protected readonly range = computed(() => slider(this.goal().remaining ?? 0, this.start()));
  /** La barra va de paso en paso: se empieza en el más cercano. */
  protected readonly monthly = linkedSignal(() => {
    const { step, max } = this.range();
    const { plannedMonthly } = this.goal();
    return plannedMonthly && plannedMonthly % step === 0
      ? plannedMonthly
      : Math.min(max, Math.max(step, Math.round(this.start() / step) * step));
  });

  protected readonly simulated = resource({
    params: () => ({ goal: this.goal(), monthly: this.monthly() }),
    loader: async ({ params: { goal, monthly }, abortSignal }) => {
      await pause(abortSignal);
      return this.ask(goal, monthly);
    },
  });
  private readonly average = resource({
    params: () => {
      const { averageMonthly } = this.progress();
      const goal = this.goal();
      return this.rhythm() && goal.targetAmount ? { goal, averageMonthly } : undefined;
    },
    loader: ({ params: { goal, averageMonthly } }) => this.ask(goal, averageMonthly),
  });
  private readonly lastSimulated = latest(this.simulated);
  protected readonly rows = computed(() => {
    const goal = this.goal();
    const says = (one: GoalProjection) =>
      one.months === undefined || !one.estimatedDate
        ? 'Más de 100 años'
        : `${formatDate(one.estimatedDate, 'month')} · ${duration(one.months)}`;
    const now = this.lastSimulated();
    const average = this.average.hasValue() ? this.average.value() : undefined;
    const needed = this.progress().requiredMonthly;
    return [
      ...(now
        ? [{ label: `Con ${this.money(now.monthly)} al mes llegarías en`, value: says(now) }]
        : []),
      ...(average
        ? [
            {
              label: `Si sigues como hasta ahora (${this.money(average.monthly)} al mes)`,
              value: says(average),
            },
          ]
        : []),
      ...(needed && goal.targetDate
        ? [{ label: `Para llegar en ${dateOf(goal)}`, value: `${this.money(needed)} al mes` }]
        : []),
    ];
  });

  protected readonly years = signal('');
  private readonly wanted = computed(() => parseAmount(this.years()));
  protected readonly invalid = computed(() => {
    const years = this.wanted();
    return !!this.years().trim() && (years === null || years < 0.1 || years > 100);
  });
  protected readonly terms = resource({
    params: () =>
      this.goal().targetAmount
        ? { goal: this.goal(), years: this.invalid() ? undefined : (this.wanted() ?? undefined) }
        : undefined,
    loader: async ({ params: { goal, years }, abortSignal }) => {
      if (years !== undefined) {
        await pause(abortSignal);
      }
      const context = new HttpContext().set(SILENT, true);
      return firstValueFrom(this.api.invoke(goalTermOptions, { goalId: goal.id, years }, context));
    },
  });
  private readonly lastTerms = latest(this.terms);
  protected readonly options = computed(() => {
    const { options = [], custom } = this.lastTerms() ?? {};
    const others = options.filter(({ years }) => years !== custom?.years);
    const all = custom ? [...others, custom].sort((a, b) => a.years - b.years) : others;
    return all.map((term: TermOption) => ({
      ...term,
      chosen: term === custom,
      reachable: term.reachable && this.rhythm(),
      label: `${term.years} ${term.years === 1 ? 'año' : 'años'}`,
      amount: this.money(term.requiredMonthly),
    }));
  });
  protected readonly reach = computed(() => {
    const { averageMonthly } = this.progress();
    return this.rhythm()
      ? `«Te alcanza» es lo que cabe en tu promedio de ${this.money(averageMonthly)} al mes.`
      : 'Cuando tengas aportes en 3 meses distintos te diré cuáles te alcanzan.';
  });
  protected readonly saving = signal(false);

  protected money(amount: number): string {
    return formatMoney(amount, this.goal().currency);
  }

  private ask({ id: goalId }: Goal, monthly: number): Promise<GoalProjection> {
    const context = new HttpContext().set(SILENT, true);
    return firstValueFrom(this.api.invoke(goalProjection, { goalId, monthly }, context));
  }

  protected async plan(): Promise<void> {
    if (this.saving()) {
      return;
    }
    this.saving.set(true);
    try {
      const body = toInput(this.goal(), { plannedMonthly: this.monthly() });
      await firstValueFrom(this.api.invoke(updateGoal, { goalId: this.goal().id, body }));
      this.toaster.show('Aporte al mes guardado.');
      this.transactions.notify();
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      this.toaster.show(error.message);
    } finally {
      this.saving.set(false);
    }
  }
}

/** Espera a que se deje de mover. Si se mueve otra vez, esta petición ya no se hace. */
async function pause(signal: AbortSignal): Promise<void> {
  await new Promise((done) => setTimeout(done, PAUSE));
  signal.throwIfAborted();
}

/** Lo último que llegó: mientras se pide otro, lo anterior sigue a la vista en vez de parpadear. */
function latest<T>(source: Resource<T | undefined>) {
  return linkedSignal<T | undefined, T | undefined>({
    source: () => (source.hasValue() ? source.value() : undefined),
    computation: (value, previous) => value ?? previous?.value,
  });
}
