import { DIALOG_DATA, Dialog, DialogRef } from '@angular/cdk/dialog';
import { Component, computed, inject } from '@angular/core';
import { FormField, FormRoot, maxLength, required, validate } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { optionalAmount } from '../../core/forms/amount-rules';
import { apiForm } from '../../core/forms/api-form';
import { Once } from '../../core/http/once';
import { Catalog } from '../../core/transactions/catalog';
import { Transactions } from '../../core/transactions/transactions';
import { ActiveWorkspace } from '../../core/workspace/active-workspace';
import { Api } from '../../shared/api/api';
import { createGoal, listGoals, updateGoal } from '../../shared/api/functions';
import { Goal, GoalInput, GoalStatus } from '../../shared/api/models';
import { amountText, parseAmount } from '../../shared/format/amounts';
import { monthName, todayIn } from '../../shared/format/dates';
import { formatMoney } from '../../shared/format/money';
import { DialogFrame, openForm } from '../../shared/ui/dialog-frame';
import { ErrorMessage } from '../../shared/ui/error-message';
import { Control, Field } from '../../shared/ui/field';
import { SubmitButton } from '../../shared/ui/submit-button';
import { Toaster } from '../../shared/ui/toast';
import { GOAL_STATUS, detectedStatus, isBehind, statusOf, toInput } from './goal';
import { savingsAccounts } from './savings-accounts';
import { Value, texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    youreStillThinkingAboutIt:
      'Aún lo estás pensando. Al ponerle un monto o hacer un aporte pasará sola a «En marcha».',
    youreSavingForThisWhen: 'Estás ahorrando para esto. Al juntar todo pasará sola a «Lograda».',
    youreNotSavingForThis: 'No ahorras para esto por ahora. Lo que juntaste se conserva.',
    youAlreadyMadeItIt: 'Ya la conseguiste. Baja en la lista, con las logradas.',
    youNoLongerWantIt: 'Ya no la quieres. Queda guardada al final de la lista, con sus aportes.',
    editGoal: 'Editar meta',
    newGoal: 'Nueva meta',
    nameIt: 'Nombre',
    eGTripToCusco: 'Ej.: Viaje a Cusco',
    howMuchDoYouWant: '¿Cuánto quieres juntar? (',
    optional: ') (opcional)',
    itsNowTheSumOf: (fromItems: Value) =>
      `Ahora vale ${fromItems}, la suma de sus gastos. Escribe un monto si quieres otro.`,
    byWhenOptional: '¿Para cuándo? (opcional)',
    month: 'Mes',
    noDate: 'Sin fecha',
    year: 'Año',
    status: 'Estado',
    chooseAStatus: 'Elige un estado',
    monthlyContributionAccountAndCurrency: 'Aporte al mes, cuenta y moneda (opcional)',
    monthlyContributionYouPlan: 'Aporte al mes que planeas (',
    currency: 'Moneda',
    accountWhereYouKeepIt: 'Cuenta donde la guardas',
    noneInParticular: 'Ninguna en especial',
    annualInterestYouEarn: 'Interés anual que te pagan (%)',
    onlyTheNameAndThe:
      'Solo el nombre y el estado son obligatorios. La foto, los gastos y los lugares los agregas después.',
    cancel: 'Cancelar',
    saveChanges: 'Guardar cambios',
    createGoal: 'Crear meta',
    youveAlreadySavedItAll: 'ya juntaste todo',
    itAlreadyHasAnAmount: 'ya tiene monto o aportes',
    enterAName: 'Escribe un nombre.',
    statusRequired: 'Elige un estado.',
    useUpTo120Characters: 'Usa hasta 120 caracteres.',
    enterAnAmountGreaterThan: 'Escribe un monto mayor que cero, o déjalo vacío.',
    chooseTheMonthAndYear: 'Elige el mes y el año.',
    thatMonthHasPassed: 'Ese mes ya pasó.',
    enterAPercentageLike5: 'Escribe un porcentaje como 5, hasta 100.',
    thatAccountUsesAnotherCurrency: 'Esa cuenta está en otra moneda. Elige otra.',
    sinceItAlreadyHasAn: (ACTIVE: Value) =>
      `Como ya tiene un monto, empezará «En marcha». ${ACTIVE}`,
    changesSaved: 'Cambios guardados.',
    goalCreated: 'Meta creada.',
  },
  en: {
    youreStillThinkingAboutIt:
      'You’re still thinking about it. Once you set an amount or add a contribution, it switches to “Active” automatically.',
    youreSavingForThisWhen:
      'You’re saving for this. Once you have it all, it switches to “Achieved” automatically.',
    youreNotSavingForThis: 'You’re not saving for this right now. What you’ve saved is kept.',
    youAlreadyMadeItIt: 'You made it. It moves down the list with the other achieved goals.',
    youNoLongerWantIt:
      'You don’t want it anymore. It stays at the bottom of the list with its contributions.',
    editGoal: 'Edit goal',
    newGoal: 'New goal',
    nameIt: 'Name',
    eGTripToCusco: 'e.g., Trip to Cusco',
    howMuchDoYouWant: 'How much do you want to save? (',
    optional: ') (optional)',
    itsNowTheSumOf: (fromItems: Value) =>
      `Right now it’s ${fromItems}, the total of its expenses. Enter an amount to use a different one.`,
    byWhenOptional: 'By when? (optional)',
    month: 'Month',
    noDate: 'No date',
    year: 'Year',
    status: 'Status',
    chooseAStatus: 'Choose a status',
    monthlyContributionAccountAndCurrency: 'Monthly contribution, account and currency (optional)',
    monthlyContributionYouPlan: 'Planned monthly contribution (',
    currency: 'Currency',
    accountWhereYouKeepIt: 'Where you keep it',
    noneInParticular: 'None in particular',
    annualInterestYouEarn: 'Annual interest (%)',
    onlyTheNameAndThe:
      'Only the name and status are required. You can add a photo, expenses and places later.',
    cancel: 'Cancel',
    saveChanges: 'Save changes',
    createGoal: 'Create goal',
    youveAlreadySavedItAll: 'you’ve already saved it all',
    itAlreadyHasAnAmount: 'it already has an amount or contributions',
    enterAName: 'Enter a name.',
    statusRequired: 'Choose a status.',
    useUpTo120Characters: 'Use up to 120 characters.',
    enterAnAmountGreaterThan: 'Enter an amount greater than zero, or leave it empty.',
    chooseTheMonthAndYear: 'Choose a month and year.',
    thatMonthHasPassed: 'That month has already passed.',
    enterAPercentageLike5: 'Enter a percentage like 5, up to 100.',
    thatAccountUsesAnotherCurrency: 'That account uses a different currency. Choose another one.',
    sinceItAlreadyHasAn: (ACTIVE: Value) =>
      `It already has an amount, so it will start as “Active”. ${ACTIVE}`,
    changesSaved: 'Changes saved.',
    goalCreated: 'Goal created.',
  },
});

const YEARS = 40;
/** Qué significa cada uno y cómo sigue. */
const MEANING: Record<GoalStatus, string> = {
  IDEA: TEXT.youreStillThinkingAboutIt,
  ACTIVE: TEXT.youreSavingForThisWhen,
  PAUSED: TEXT.youreNotSavingForThis,
  ACHIEVED: TEXT.youAlreadyMadeItIt,
  CANCELLED: TEXT.youNoLongerWantIt,
};

export interface GoalDialogData {
  catalog: Catalog;
  /** Las que ya hay. */
  goals: readonly Goal[];
  /** La que se edita. Sin ella se crea una. */
  goal?: Goal;
}

/** Crear una meta, o editar la que se indique. */
export function openGoal(dialog: Dialog, data: GoalDialogData) {
  return openForm<Goal>(dialog, GoalDialog, data);
}

/** Crear una meta solo con su nombre, o editar su monto, su fecha y cómo se ahorra para ella. */
@Component({
  selector: 'app-goal-dialog',
  imports: [Control, DialogFrame, ErrorMessage, Field, FormField, FormRoot, SubmitButton],
  template: `
    <app-dialog-frame [heading]="goal ? t.editGoal : t.newGoal" [busy]="form.busy()">
      <form class="form" [formRoot]="form.fields">
        <app-field [label]="t.nameIt">
          <input
            appControl
            autocomplete="off"
            [placeholder]="t.eGTripToCusco"
            [formField]="form.fields.name"
          />
        </app-field>
        <app-field [label]="t.howMuchDoYouWant + currency() + t.optional">
          <input
            appControl
            inputmode="decimal"
            autocomplete="off"
            placeholder="0.00"
            [formField]="form.fields.targetAmount"
          />
        </app-field>
        @if (fromItems) {
          <p class="hint">
            {{ t.itsNowTheSumOf(fromItems) }}
          </p>
        }
        <fieldset>
          <legend>{{ t.byWhenOptional }}</legend>
          <div class="date">
            <app-field [label]="t.month">
              <select appControl [formField]="form.fields.month">
                <option value="">{{ t.noDate }}</option>
                @for (month of months; track month.value) {
                  <option [value]="month.value">{{ month.label }}</option>
                }
              </select>
            </app-field>
            <app-field [label]="t.year">
              <select appControl [formField]="form.fields.targetDate">
                <option value="">—</option>
                @for (year of years; track year) {
                  <option [value]="year">{{ year }}</option>
                }
              </select>
            </app-field>
          </div>
        </fieldset>
        <app-field [label]="t.status">
          <select appControl [formField]="form.fields.status">
            @if (!goal) {
              <option value="" disabled>{{ t.chooseAStatus }}</option>
            }
            @for (status of statuses; track status.value) {
              <option [value]="status.value" [disabled]="status.behind">
                {{ status.label }}
              </option>
            }
          </select>
        </app-field>
        <p class="notice" [hidden]="!meaning()" aria-live="polite">{{ meaning() }}</p>
        <details [open]="!!goal">
          <summary class="link">{{ t.monthlyContributionAccountAndCurrency }}</summary>
          <div class="pair">
            <app-field [label]="t.monthlyContributionYouPlan + currency() + ')'">
              <input
                appControl
                inputmode="decimal"
                autocomplete="off"
                placeholder="0.00"
                [formField]="form.fields.plannedMonthly"
              />
            </app-field>
            <app-field [label]="t.currency">
              <select appControl [formField]="form.fields.currency">
                @for (one of currencies; track one) {
                  <option [value]="one">{{ one }}</option>
                }
              </select>
            </app-field>
            <app-field [label]="t.accountWhereYouKeepIt">
              <select appControl [formField]="form.fields.linkedAccountId">
                <option value="">{{ t.noneInParticular }}</option>
                @for (account of accounts(); track account.id) {
                  <option [value]="account.id">{{ data.catalog.names.get(account.id) }}</option>
                }
              </select>
            </app-field>
            <app-field [label]="t.annualInterestYouEarn">
              <input
                appControl
                inputmode="decimal"
                autocomplete="off"
                placeholder="0"
                [formField]="form.fields.expectedReturnRate"
              />
            </app-field>
          </div>
        </details>
        @if (!goal) {
          <p class="hint">
            {{ t.onlyTheNameAndThe }}
          </p>
        }
        <app-error-message [error]="form.error()" />
        <div class="actions">
          <button
            type="button"
            class="btn"
            [attr.aria-disabled]="form.busy() || null"
            (click)="cancel()"
          >
            {{ t.cancel }}
          </button>
          <app-submit-button
            [label]="goal ? t.saveChanges : t.createGoal"
            [busy]="form.busy()"
            [wait]="form.wait()"
          />
        </div>
      </form>
    </app-dialog-frame>
  `,
  styles: `
    .notice {
      margin: 0;
    }
    summary {
      cursor: pointer;
    }
    fieldset {
      min-inline-size: 0;
      margin: 0;
      padding: 0;
      border: 0;
    }
    legend {
      padding: 0;
      font-size: var(--text-sm);
      font-weight: 600;
    }
    .date {
      display: grid;
      grid-template-columns: 3fr 2fr;
      gap: var(--space-3);
    }
  `,
})
export class GoalDialog {
  protected readonly t = TEXT;
  private readonly api = inject(Api);
  private readonly toaster = inject(Toaster);
  private readonly transactions = inject(Transactions);
  private readonly dialog = inject<DialogRef<Goal>>(DialogRef);
  private readonly workspace = inject(ActiveWorkspace).workspace();
  protected readonly data = inject<GoalDialogData>(DIALOG_DATA);
  protected readonly goal = this.data.goal;
  private readonly base = this.workspace?.baseCurrency ?? '';
  private readonly today = todayIn(this.workspace?.timezone ?? 'UTC');
  protected readonly fromItems = this.goal?.targetFromItems
    ? formatMoney(this.goal.targetAmount ?? 0, this.goal.currency)
    : null;

  protected readonly months = Array.from({ length: 12 }, (_, i) => {
    const value = String(i + 1).padStart(2, '0');
    return { value, label: monthName(`2026-${value}`) };
  });
  private readonly thisYear = Number(this.today.slice(0, 4));
  protected readonly years = [
    // Una fecha que ya pasó también se tiene que ver
    ...(this.goal?.targetDate && this.goal.targetDate.slice(0, 4) < String(this.thisYear)
      ? [this.goal.targetDate.slice(0, 4)]
      : []),
    ...Array.from({ length: YEARS }, (_, i) => String(this.thisYear + i)),
  ];
  protected readonly currencies = [
    ...new Set([
      this.goal?.currency ?? this.base,
      this.base,
      ...this.data.catalog.accounts.map(({ currency }) => currency),
    ]),
  ];

  /** El que se ve, que puede ir más adelantado que el guardado. */
  private readonly shown: GoalStatus | '' = this.goal ? statusOf(this.goal) : '';
  protected readonly statuses = Object.entries(GOAL_STATUS).map(([key, label]) => {
    const value = key as GoalStatus;
    const behind = !!this.goal && isBehind(value, this.goal);
    const reason =
      this.goal && detectedStatus(this.goal) === 'ACHIEVED'
        ? TEXT.youveAlreadySavedItAll
        : TEXT.itAlreadyHasAnAmount;
    return { value, label: behind ? `${label} (${reason})` : label, behind };
  });
  private readonly once = new Once(this.data.goals, () =>
    firstValueFrom(this.api.invoke(listGoals)),
  );

  protected readonly form = apiForm({
    initial: {
      name: this.goal?.name ?? '',
      targetAmount: this.goal?.targetFromItems
        ? ''
        : amountText(this.goal?.targetAmount, this.goal?.currency ?? this.base),
      month: this.goal?.targetDate?.slice(5, 7) ?? '',
      // El año. Se llama así para que un error del servidor sobre la fecha se vea aquí
      targetDate: this.goal?.targetDate?.slice(0, 4) ?? '',
      status: this.shown,
      plannedMonthly: amountText(this.goal?.plannedMonthly, this.goal?.currency ?? this.base),
      currency: this.goal?.currency ?? this.base,
      linkedAccountId: this.goal?.linkedAccountId ?? '',
      expectedReturnRate: percentText(this.goal?.expectedReturnRate),
    },
    rules: (path) => {
      required(path.name, { message: TEXT.enterAName });
      required(path.status, { message: TEXT.statusRequired });
      maxLength(path.name, 120, { message: TEXT.useUpTo120Characters });
      for (const field of [path.targetAmount, path.plannedMonthly]) {
        optionalAmount(field, () => this.form.model().currency);
        validate(field, ({ value }) =>
          parseAmount(value()) === 0
            ? { kind: 'positive', message: TEXT.enterAnAmountGreaterThan }
            : undefined,
        );
      }
      validate(path.targetDate, ({ value, valueOf }) =>
        !!value() !== !!valueOf(path.month)
          ? { kind: 'half', message: TEXT.chooseTheMonthAndYear }
          : value() &&
              this.period() !== this.goal?.targetDate?.slice(0, 7) &&
              this.period() < this.today.slice(0, 7)
            ? { kind: 'past', message: TEXT.thatMonthHasPassed }
            : undefined,
      );
      validate(path.expectedReturnRate, ({ value }) =>
        value().trim() && (parseAmount(value()) ?? 1000) > 100
          ? { kind: 'percent', message: TEXT.enterAPercentageLike5 }
          : undefined,
      );
      validate(path.linkedAccountId, ({ value }) =>
        value() && !this.accounts().some(({ id }) => id === value())
          ? { kind: 'currency', message: TEXT.thatAccountUsesAnotherCurrency }
          : undefined,
      );
    },
    send: () => this.save(),
  });
  protected readonly currency = computed(() => this.form.model().currency);
  protected readonly accounts = computed(() =>
    savingsAccounts(this.data.catalog.accounts, this.currency(), this.goal?.linkedAccountId),
  );
  private readonly period = computed(() => {
    const { month, targetDate } = this.form.model();
    return month && targetDate ? `${targetDate}-${month}` : '';
  });
  protected readonly meaning = computed(() => {
    const { status, targetAmount } = this.form.model();
    // Al crearla no hay nada que la adelante todavía, salvo el monto que se está escribiendo
    return status === 'IDEA' && !this.goal && parseAmount(targetAmount)
      ? TEXT.sinceItAlreadyHasAn(MEANING.ACTIVE)
      : status && MEANING[status];
  });

  private async save(): Promise<void> {
    const { goal } = this;
    const value = this.form.model();
    const period = this.period();
    const percent = parseAmount(value.expectedReturnRate);
    const change: GoalInput = {
      name: value.name.trim(),
      targetAmount: parseAmount(value.targetAmount) ?? undefined,
      currency: value.currency,
      plannedMonthly: parseAmount(value.plannedMonthly) ?? undefined,
      linkedAccountId: value.linkedAccountId || undefined,
      expectedReturnRate: percent ? Number((percent / 100).toFixed(4)) : undefined,
      // Un día exacto que no se tocó se conserva
      ...(period && period === goal?.targetDate?.slice(0, 7)
        ? {}
        : period
          ? { targetDate: `${period}-01`, datePrecision: 'MONTH' }
          : { targetDate: undefined, datePrecision: undefined }),
      // Sin tocarlo se conserva el guardado: si no, lo que avanzó solo quedaría fijo
      ...(value.status && value.status !== this.shown ? { status: value.status } : {}),
    };
    const saved = goal
      ? await firstValueFrom(
          this.api.invoke(updateGoal, { goalId: goal.id, body: toInput(goal, change) }),
        )
      : await this.once.create(
          () => firstValueFrom(this.api.invoke(createGoal, { body: change })),
          (one) => one.name === change.name && one.targetAmount === change.targetAmount,
        );
    this.toaster.show(goal ? TEXT.changesSaved : TEXT.goalCreated);
    this.transactions.notify();
    this.dialog.close(saved);
  }

  protected cancel(): void {
    if (!this.form.busy()) {
      this.dialog.close();
    }
  }
}

/** `0.05` como lo guarda el servidor, `5` como se dice. */
function percentText(rate: number | undefined): string {
  return rate ? String(Number((rate * 100).toFixed(2))) : '';
}
