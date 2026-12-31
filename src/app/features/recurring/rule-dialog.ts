import { DIALOG_DATA, Dialog, DialogRef } from '@angular/cdk/dialog';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { FormField, FormRoot, maxLength, required, validate } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { positiveAmount } from '../../core/forms/amount-rules';
import { apiForm } from '../../core/forms/api-form';
import { ApiError } from '../../core/http/api-error';
import { Once } from '../../core/http/once';
import { lookBackFrom, staysBehind } from '../../core/recurring/stays-behind';
import { cardRole } from '../../core/transactions/cards';
import {
  NEW_CATEGORY,
  categoryChoices,
  categoryNamed,
  categoryRules,
} from '../../core/transactions/categories';
import { Catalog } from '../../core/transactions/catalog';
import { CategoryField } from '../../core/transactions/category-field';
import { suggestedRate } from '../../core/transactions/entry';
import { Transactions } from '../../core/transactions/transactions';
import { ActiveWorkspace } from '../../core/workspace/active-workspace';
import { Api } from '../../shared/api/api';
import { createRule, listRules, listTransactions, updateRule } from '../../shared/api/functions';
import { Category, RecurringRule, RecurringRuleInput, Transaction } from '../../shared/api/models';
import { amountText, parseAmount } from '../../shared/format/amounts';
import { WEEKDAYS, formatDate, todayIn, weekdayName, weekdayOf } from '../../shared/format/dates';
import { formatMoney } from '../../shared/format/money';
import { askToConfirm } from '../../shared/ui/confirm-dialog';
import { DialogFrame } from '../../shared/ui/dialog-frame';
import { ErrorMessage } from '../../shared/ui/error-message';
import { Control, Field } from '../../shared/ui/field';
import { SubmitButton } from '../../shared/ui/submit-button';
import { Toaster } from '../../shared/ui/toast';
import { Value, texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    editRecurringItem: 'Editar fijo',
    newRecurringItem: 'Nuevo fijo',
    type: 'Tipo',
    expense: 'Egreso',
    income: 'Ingreso',
    nameIt: 'Nombre',
    eGSalary: 'Ej.: Sueldo',
    eGInternet: 'Ej.: Internet',
    amount: 'Monto (',
    account: 'Cuenta',
    repeats: 'Se repite',
    everyMonth: 'Cada mes',
    everyWeek: 'Cada semana',
    dayOfTheWeek: 'Día de la semana',
    itCountsTheRealWeeks: 'El total del mes cuenta las semanas que trae de verdad: 4 o 5.',
    dayOfTheMonth: 'Día del mes',
    inShorterMonthsItWill: 'En los meses más cortos será el último día.',
    whenTheDayComes: 'Cuando llegue el día',
    leaveItPending: 'Dejarlo pendiente',
    recordItAutomatically: 'Anotarlo solo',
    youConfirm: 'Tú confirmas:',
    itShowsInPendingIn: (part: Value) =>
      `sale en Pendientes del Resumen y no cambia tus saldos hasta que lo marques como ${part}. Mejor si el monto varía, como la luz.`,
    itsRecordedAutomaticallyOnThat: 'Se anota solo ese día',
    andRaisesYourBalanceWithout: 'y sube tu saldo, sin preguntarte.',
    andLowersYourBalanceWithout:
      'y baja tu saldo, sin preguntarte. No comprueba si la cuenta tiene ese dinero.',
    theExchangeRateFromTo: (currency: Value, base: Value) =>
      `Falta el tipo de cambio de ${currency} a ${base}:`,
    withoutItItCantBe:
      'sin él no se podrá anotar. Se guarda al registrar cualquier movimiento con esa cuenta.',
    starts: 'Empieza',
    endsOptional: 'Termina (opcional)',
    pendingOnesChangeToo:
      'Lo que está por confirmar también se actualiza, sin cambiar de fecha. Lo ya confirmado no cambia.',
    cancel: 'Cancelar',
    saveChanges: 'Guardar cambios',
    save: 'Guardar',
    enterAName: 'Escribe un nombre.',
    useUpTo80Characters: 'Usa hasta 80 caracteres.',
    chooseAnAccount: 'Elige una cuenta.',
    enterADayFrom1: 'Escribe un día del 1 al 31.',
    chooseTheDate: 'Elige la fecha.',
    itCantEndBeforeIt: 'No puede terminar antes de empezar.',
    saved: 'Guardado.',
    savedItAlreadyShowsIn: 'Guardado. Ya sale en el Resumen y en Semana.',
    savedTheNextOneIs: (nextRun: Value) => `Guardado. El próximo es el ${nextRun}.`,
    recurringItemSaved: 'Fijo guardado',
    changesWhatsComing: (nextRun: Value) =>
      `El cambio vale para lo que está por confirmar y lo que viene: el próximo es el ${nextRun}.`,
    alreadyConfirmed: (name: Value, date: Value, amount: Value, account: Value) =>
      `«${name}» del ${date} ya está confirmado y sigue como estaba: ${amount} en ${account}.`,
    leaveIt: 'Dejarlo así',
    editThatTransaction: 'Editar ese movimiento',
    received: 'recibido',
    paid: 'pagado',
  },
  en: {
    editRecurringItem: 'Edit recurring transaction',
    newRecurringItem: 'New recurring transaction',
    type: 'Type',
    expense: 'Expense',
    income: 'Income',
    nameIt: 'Name',
    eGSalary: 'e.g., Salary',
    eGInternet: 'e.g., Internet',
    amount: 'Amount (',
    account: 'Account',
    repeats: 'Repeats',
    everyMonth: 'Every month',
    everyWeek: 'Every week',
    dayOfTheWeek: 'Day of the week',
    itCountsTheRealWeeks: 'Monthly totals count the weeks each month really has: 4 or 5.',
    dayOfTheMonth: 'Day of the month',
    inShorterMonthsItWill: 'In shorter months, it will be the last day.',
    whenTheDayComes: 'When the day comes',
    leaveItPending: 'Leave it pending',
    recordItAutomatically: 'Add it automatically',
    youConfirm: 'You confirm:',
    itShowsInPendingIn: (part: Value) =>
      `it shows up as pending in Summary and doesn’t change your balances until you mark it as ${part}. Best when the amount varies, like electricity.`,
    itsRecordedAutomaticallyOnThat: 'It’s added automatically on that day',
    andRaisesYourBalanceWithout: 'and raises your balance without asking you.',
    andLowersYourBalanceWithout:
      'and lowers your balance without asking you. It doesn’t check whether the account has enough money.',
    theExchangeRateFromTo: (currency: Value, base: Value) =>
      `There’s no exchange rate from ${currency} to ${base}:`,
    withoutItItCantBe:
      'it can’t be added without one. The rate is saved when you add any transaction with that account.',
    starts: 'Starts',
    endsOptional: 'Ends (optional)',
    pendingOnesChangeToo:
      'Pending transactions are updated too, but keep their dates. Confirmed ones don’t change.',
    cancel: 'Cancel',
    saveChanges: 'Save changes',
    save: 'Save',
    enterAName: 'Enter a name.',
    useUpTo80Characters: 'Use up to 80 characters.',
    chooseAnAccount: 'Choose an account.',
    enterADayFrom1: 'Enter a day from 1 to 31.',
    chooseTheDate: 'Choose a date.',
    itCantEndBeforeIt: 'It can’t end before it starts.',
    saved: 'Saved.',
    savedItAlreadyShowsIn: 'Saved. It’s already in Summary and Week.',
    savedTheNextOneIs: (nextRun: Value) => `Saved. The next one is on ${nextRun}.`,
    recurringItemSaved: 'Recurring transaction saved',
    changesWhatsComing: (nextRun: Value) =>
      `The change applies to pending and upcoming ones. The next one is on ${nextRun}.`,
    alreadyConfirmed: (name: Value, date: Value, amount: Value, account: Value) =>
      `“${name}” on ${date} is already confirmed and stays as it was: ${amount} in ${account}.`,
    leaveIt: 'Leave it as is',
    editThatTransaction: 'Edit that transaction',
    received: 'received',
    paid: 'paid',
  },
});

export interface RuleDialogData {
  catalog: Catalog;
  rules: readonly RecurringRule[];
  /** El que se edita. Sin él se crea uno. */
  rule?: RecurringRule;
}

/** Un gasto o ingreso que se repite cada mes o cada semana. */
@Component({
  selector: 'app-rule-dialog',
  imports: [
    CategoryField,
    Control,
    DialogFrame,
    ErrorMessage,
    Field,
    FormField,
    FormRoot,
    SubmitButton,
  ],
  template: `
    <app-dialog-frame
      [heading]="rule ? t.editRecurringItem : t.newRecurringItem"
      [busy]="form.busy()"
    >
      <form class="form" [formRoot]="form.fields">
        <fieldset class="segmented" [class.expense]="!income()">
          <legend>{{ t.type }}</legend>
          <label>
            <input type="radio" value="EXPENSE" [formField]="form.fields.type" />
            <span>{{ t.expense }}</span>
          </label>
          <label>
            <input type="radio" value="INCOME" [formField]="form.fields.type" />
            <span>{{ t.income }}</span>
          </label>
        </fieldset>
        <fieldset class="segmented">
          <legend>{{ t.repeats }}</legend>
          <label>
            <input type="radio" value="MONTH" [formField]="form.fields.every" />
            <span>{{ t.everyMonth }}</span>
          </label>
          <label>
            <input type="radio" value="WEEK" [formField]="form.fields.every" />
            <span>{{ t.everyWeek }}</span>
          </label>
        </fieldset>
        <div class="pair">
          <app-field [label]="t.nameIt">
            <input
              appControl
              autocomplete="off"
              [placeholder]="income() ? t.eGSalary : t.eGInternet"
              [formField]="form.fields.name"
            />
          </app-field>
          <app-field [label]="t.amount + currency() + ')'">
            <input
              appControl
              inputmode="decimal"
              autocomplete="off"
              placeholder="0.00"
              [class.expense]="!income()"
              [class.income]="income()"
              [formField]="form.fields.amount"
            />
          </app-field>
          <app-field [label]="t.account">
            <select appControl [formField]="form.fields.accountId">
              @for (account of accounts; track account.id) {
                <option [value]="account.id">{{ data.catalog.names.get(account.id) }}</option>
              }
            </select>
          </app-field>
          @if (weekly()) {
            <app-field [label]="t.dayOfTheWeek">
              <select appControl [formField]="form.fields.dayOfWeek">
                @for (day of weekdays; track day.value) {
                  <option [value]="day.value">{{ day.label }}</option>
                }
              </select>
            </app-field>
          } @else {
            <app-field [label]="t.dayOfTheMonth">
              <input
                appControl
                inputmode="numeric"
                autocomplete="off"
                placeholder="15"
                [formField]="form.fields.dayOfMonth"
              />
            </app-field>
          }
          <app-category-field
            [category]="form.fields.categoryId"
            [name]="form.fields.categoryName"
            [choices]="choices()"
          />
        </div>
        @if (weekly()) {
          <p class="hint">{{ t.itCountsTheRealWeeks }}</p>
        } @else if (shortMonths()) {
          <p class="hint">{{ t.inShorterMonthsItWill }}</p>
        }
        <fieldset class="segmented">
          <legend>{{ t.whenTheDayComes }}</legend>
          <label>
            <input type="radio" value="ASK" [formField]="form.fields.mode" />
            <span>{{ t.leaveItPending }}</span>
          </label>
          <label>
            <input type="radio" value="AUTO" [formField]="form.fields.mode" />
            <span>{{ t.recordItAutomatically }}</span>
          </label>
        </fieldset>
        <p class="notice">
          @if (form.model().mode === 'ASK') {
            <strong>{{ t.youConfirm }}</strong>
            {{ t.itShowsInPendingIn(income() ? t.received : t.paid) }}
          } @else {
            <strong>{{ t.itsRecordedAutomaticallyOnThat }}</strong>
            {{ income() ? t.andRaisesYourBalanceWithout : t.andLowersYourBalanceWithout }}
          }
        </p>
        @if (missingRate()) {
          <p class="notice" role="status">
            <strong>{{ t.theExchangeRateFromTo(currency(), base) }}</strong>
            {{ t.withoutItItCantBe }}
          </p>
        }
        <div class="pair">
          <app-field [label]="t.starts">
            <input appControl type="date" [formField]="form.fields.startDate" />
          </app-field>
          <app-field [label]="t.endsOptional">
            <input appControl type="date" [formField]="form.fields.endDate" />
          </app-field>
        </div>
        @if (rule) {
          <p class="hint">{{ t.pendingOnesChangeToo }}</p>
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
            [label]="rule ? t.saveChanges : t.save"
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
  `,
})
export class RuleDialog {
  protected readonly t = TEXT;
  private readonly api = inject(Api);
  private readonly toaster = inject(Toaster);
  private readonly transactions = inject(Transactions);
  private readonly dialogs = inject(Dialog);
  private readonly dialog = inject<DialogRef>(DialogRef);
  private readonly workspace = inject(ActiveWorkspace).workspace();
  protected readonly data = inject<RuleDialogData>(DIALOG_DATA);
  protected readonly rule = this.data.rule;

  protected readonly base = this.workspace?.baseCurrency ?? '';
  private readonly today = todayIn(this.workspace?.timezone ?? 'UTC');
  /** Una archivada solo si ya la tenía. */
  protected readonly accounts = this.data.catalog.accounts.filter(
    ({ id, archived }) => !archived || id === this.rule?.accountId,
  );
  private readonly categories = signal<readonly Category[]>(this.data.catalog.categories);
  private readonly once = new Once(this.data.rules, () =>
    firstValueFrom(this.api.invoke(listRules)),
  );

  protected readonly form = apiForm({
    initial: this.read(this.rule),
    rules: (path) => {
      required(path.name, { message: TEXT.enterAName });
      maxLength(path.name, 80, { message: TEXT.useUpTo80Characters });
      positiveAmount(path.amount, () => this.currency());
      required(path.accountId, { message: TEXT.chooseAnAccount });
      categoryRules(path);
      validate(path.dayOfMonth, ({ value, valueOf }) =>
        valueOf(path.every) === 'WEEK' || /^([1-9]|[12]\d|3[01])$/.test(value().trim())
          ? undefined
          : { kind: 'day', message: TEXT.enterADayFrom1 },
      );
      required(path.startDate, { message: TEXT.chooseTheDate });
      validate(path.endDate, ({ value, valueOf }) =>
        value() && value() < valueOf(path.startDate)
          ? { kind: 'before', message: TEXT.itCantEndBeforeIt }
          : undefined,
      );
    },
    fieldOfCode: {
      AMOUNT_MUST_BE_POSITIVE: 'amount',
      CATEGORY_KIND_MISMATCH: 'categoryId',
      CATEGORY_NAME_TAKEN: 'categoryName',
    },
    send: () => this.save(),
  });

  protected readonly income = computed(() => this.form.model().type === 'INCOME');
  private readonly kind = computed(() => (this.income() ? 'INCOME' : 'EXPENSE'));
  protected readonly choices = computed(() =>
    categoryChoices(this.categories(), this.kind(), this.rule?.categoryId),
  );
  protected readonly currency = computed(
    () => this.accounts.find(({ id }) => id === this.form.model().accountId)?.currency ?? this.base,
  );
  protected readonly weekly = computed(() => this.form.model().every === 'WEEK');
  protected readonly weekdays = WEEKDAYS.map((value) => ({ value, label: weekdayName(value) }));
  protected readonly shortMonths = computed(() => Number(this.form.model().dayOfMonth) > 28);
  /** El servidor lo anotará con el último guardado; sin ninguno no puede, y no hay a quién avisar. */
  protected readonly missingRate = computed(
    () =>
      this.currency() !== this.base &&
      suggestedRate(this.data.catalog.rates, this.currency(), this.base, this.today) === undefined,
  );

  constructor() {
    // Una categoría de egreso no vale para un ingreso, y sin ninguna se pide el nombre de la primera
    effect(() => {
      const { categoryId } = this.form.model();
      const choices = this.choices();
      const valid =
        choices.length === 0
          ? categoryId === NEW_CATEGORY
          : ['', NEW_CATEGORY].includes(categoryId) || choices.some(({ id }) => id === categoryId);
      if (!valid) {
        this.form.model.update((value) => ({
          ...value,
          categoryId: choices.length === 0 ? NEW_CATEGORY : '',
        }));
      }
    });
  }

  private read(rule: RecurringRule | undefined) {
    const account =
      this.accounts.find(({ id }) => id === rule?.accountId) ??
      this.accounts.find(
        ({ type, currency }) => type !== 'CREDIT_CARD' && currency === this.base,
      ) ??
      this.accounts.at(0);
    return {
      type: rule?.type ?? 'EXPENSE',
      name: rule?.name ?? '',
      amount: amountText(rule?.amount, account?.currency ?? this.base),
      accountId: account?.id ?? '',
      every: rule?.dayOfWeek ? 'WEEK' : 'MONTH',
      dayOfMonth: rule?.dayOfMonth?.toString() ?? '',
      dayOfWeek: rule?.dayOfWeek ?? weekdayOf(this.today),
      categoryId: rule?.categoryId ?? '',
      categoryName: '',
      mode: rule?.isEstimated === false ? 'AUTO' : 'ASK',
      startDate: rule?.startDate ?? this.today,
      endDate: rule?.endDate ?? '',
    };
  }

  private async save(): Promise<void> {
    if (this.form.model().categoryId === NEW_CATEGORY) {
      const { categoryName } = this.form.model();
      const chosen = await categoryNamed(this.api, this.categories(), this.kind(), categoryName);
      // Queda elegida: si después falla lo demás, al reintentar no se crea otra vez
      this.categories.update((all) => [...all.filter(({ id }) => id !== chosen.id), chosen]);
      this.form.model.update((value) => ({ ...value, categoryId: chosen.id, categoryName: '' }));
    }
    const { rule } = this;
    const body = this.body();
    const saved = rule
      ? await firstValueFrom(this.api.invoke(updateRule, { ruleId: rule.id, body }))
      : await this.once.create(
          () => firstValueFrom(this.api.invoke(createRule, { body })),
          (one) =>
            one.name === body.name &&
            one.type === body.type &&
            one.amount === body.amount &&
            one.accountId === body.accountId &&
            one.dayOfMonth === body.dayOfMonth &&
            one.dayOfWeek === body.dayOfWeek,
        );
    const behind = rule && (await this.behind(rule, saved));
    this.transactions.notify();
    this.dialog.close();
    if (behind) {
      this.explain(behind, saved);
    } else {
      this.toaster.show(this.outcome(saved));
    }
  }

  /** El último ya confirmado, si se quedó con lo que se acaba de cambiar. */
  private async behind(before: RecurringRule, after: RecurringRule) {
    try {
      const { items } = await firstValueFrom(
        this.api.invoke(listTransactions, {
          from: lookBackFrom(before, this.today),
          to: this.today,
          type: before.type,
          categoryId: before.categoryId,
          status: 'POSTED',
          limit: 200,
        }),
      );
      return staysBehind(items, before, after);
    } catch (error) {
      // El fijo ya se guardó: sin esta consulta solo falta la explicación
      if (!(error instanceof ApiError)) throw error;
      return undefined;
    }
  }

  private explain(original: Transaction, { nextRun }: RecurringRule): void {
    const { accounts, names } = this.data.catalog;
    const { amount, currency, accountId, date, note } = original;
    const confirmed = TEXT.alreadyConfirmed(
      note ?? '',
      formatDate(date, 'short'),
      formatMoney(amount, currency),
      names.get(accountId) ?? '',
    );
    let edit = false;
    askToConfirm(this.dialogs, {
      heading: TEXT.recurringItemSaved,
      message: nextRun
        ? `${TEXT.changesWhatsComing(formatDate(nextRun, 'short'))} ${confirmed}`
        : confirmed,
      action: TEXT.editThatTransaction,
      cancel: TEXT.leaveIt,
      harmless: true,
      run: () => Promise.resolve((edit = true)),
    }).closed.subscribe(() => {
      // Al cerrarse, y no antes: devuelve el foco a la página y se lo quitaría al formulario
      if (edit) {
        void this.transactions.open({ original, card: cardRole(original, accounts) });
      }
    });
  }

  /** Lo que ya toca lo anota el servidor un poco después, no al guardar. */
  private outcome({ nextRun }: RecurringRule): string {
    return !nextRun
      ? TEXT.saved
      : nextRun <= this.today
        ? TEXT.savedItAlreadyShowsIn
        : TEXT.savedTheNextOneIs(formatDate(nextRun, 'short'));
  }

  private body(): RecurringRuleInput {
    const value = this.form.model();
    return {
      type: this.kind(),
      name: value.name.trim(),
      amount: parseAmount(value.amount) ?? 0,
      accountId: value.accountId,
      categoryId: value.categoryId,
      ...(this.weekly()
        ? { dayOfWeek: value.dayOfWeek }
        : { dayOfMonth: Number(value.dayOfMonth) }),
      isEstimated: value.mode === 'ASK',
      startDate: value.startDate,
      endDate: value.endDate || undefined,
      active: this.rule?.active ?? true,
    };
  }

  protected cancel(): void {
    if (!this.form.busy()) {
      this.dialog.close();
    }
  }
}
