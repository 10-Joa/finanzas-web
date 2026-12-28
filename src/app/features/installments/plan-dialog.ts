import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormField, FormRoot, maxLength, required, validate } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { optionalAmount, positiveAmount } from '../../core/forms/amount-rules';
import { apiForm } from '../../core/forms/api-form';
import { Once } from '../../core/http/once';
import {
  NEW_CATEGORY,
  categoryChoices,
  categoryNamed,
  categoryRules,
} from '../../core/transactions/categories';
import { Catalog } from '../../core/transactions/catalog';
import { CategoryField } from '../../core/transactions/category-field';
import { suggestedRate } from '../../core/transactions/entry';
import { rememberRate } from '../../core/transactions/remember-rate';
import { Transactions } from '../../core/transactions/transactions';
import { ActiveWorkspace } from '../../core/workspace/active-workspace';
import { Api } from '../../shared/api/api';
import { createPlan, listPlans } from '../../shared/api/functions';
import { Category, InstallmentPlan, InstallmentPlanInput } from '../../shared/api/models';
import { parseAmount, parseRate, rateText } from '../../shared/format/amounts';
import { addMonths, dayOf, formatDate, inSentence, todayIn } from '../../shared/format/dates';
import { formatMoney } from '../../shared/format/money';
import { DialogFrame } from '../../shared/ui/dialog-frame';
import { ErrorMessage } from '../../shared/ui/error-message';
import { Control, Field } from '../../shared/ui/field';
import { SubmitButton } from '../../shared/ui/submit-button';
import { Toaster } from '../../shared/ui/toast';
import { estimate } from './schedule';
import { counted, texts, Value } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    newInstallmentPurchase: 'Nueva compra en cuotas',
    whatYouBought: 'Qué compraste',
    eGPhone: 'Ej.: Celular',
    card: 'Tarjeta',
    totalAmount: 'Monto total (',
    numberOfInstallments: 'N.º de cuotas',
    interest: 'Interés',
    noInterest: 'Sin interés',
    withInterest: 'Con interés',
    enterOneOfTheTwo: 'Escribe uno de los dos. Lo más fácil es la cuota que te dijo el banco.',
    approximateInstallment: 'Cuota aproximada',
    orTheAnnualRateTea: 'O la tasa anual (TEA, %)',
    firstInstallment: 'Primera cuota',
    alsoRecordThePurchaseOn: 'Anotar también la compra en la tarjeta',
    purchaseDate: 'Fecha de la compra',
    exchangeRate: 'Tipo de cambio: ',
    per1: ' por 1 ',
    onlyIfYouAlreadyRecorded:
      'Solo si ya la anotaste, o si ya está dentro de la deuda con la que creaste la tarjeta.',
    estimatedInstallment: 'Cuota estimada',
    cancel: 'Cancelar',
    createPlan: 'Crear plan',
    enterWhatYouBought: 'Escribe qué compraste.',
    useUpTo120Characters: 'Usa hasta 120 caracteres.',
    enterANumberFrom1: (max: Value) => `Escribe un número del 1 al ${max}.`,
    enterTheInstallmentOrThe: 'Escribe la cuota o la tasa anual.',
    leaveOnlyOneTheInstallment: 'Deja solo uno: la cuota o la tasa.',
    itDoesntCoverThePurchase: (least: Value) => `No cubre la compra: debe ser al menos ${least}.`,
    enterTheRateAsA: 'Escribe la tasa en porcentaje, como 24.',
    chooseTheDate: 'Elige la fecha.',
    itCantBeDueBefore: 'No puede vencer antes de la compra.',
    thatDayHasntComeYet: 'Ese día aún no llega.',
    enterTheExchangeRateLike: 'Escribe el tipo de cambio, como 3.74.',
    theLastOneOf: (last: Value) => `, la última de ${last}`,
    untilItsAnEstimateIt: (how: Value, lastMonth: Value) =>
      `${how}, hasta ${lastMonth}. Es un estimado: puede variar por desgravamen o intereses; al pagar anotas el monto real.`,
    planCreated: 'Plan creado.',
    installments: ['cuota', 'cuotas'],
  },
  en: {
    newInstallmentPurchase: 'New installment plan',
    whatYouBought: 'What you bought',
    eGPhone: 'e.g., Phone',
    card: 'Card',
    totalAmount: 'Total amount (',
    numberOfInstallments: 'Number of installments',
    interest: 'Interest',
    noInterest: 'No interest',
    withInterest: 'With interest',
    enterOneOfTheTwo:
      'Enter one or the other. The easiest is the installment amount your bank gave you.',
    approximateInstallment: 'Approximate installment amount',
    orTheAnnualRateTea: 'Or the effective annual rate (%)',
    firstInstallment: 'First installment',
    alsoRecordThePurchaseOn: 'Also add the purchase to the card',
    purchaseDate: 'Purchase date',
    exchangeRate: 'Exchange rate: ',
    per1: ' per 1 ',
    onlyIfYouAlreadyRecorded:
      'Do this only if you already added it, or if it’s already part of the card’s opening debt.',
    estimatedInstallment: 'Estimated installment',
    cancel: 'Cancel',
    createPlan: 'Create plan',
    enterWhatYouBought: 'Enter what you bought.',
    useUpTo120Characters: 'Use up to 120 characters.',
    enterANumberFrom1: (max: Value) => `Enter a number from 1 to ${max}.`,
    enterTheInstallmentOrThe: 'Enter the installment amount or the annual rate.',
    leaveOnlyOneTheInstallment: 'Enter only one: the installment amount or the rate.',
    itDoesntCoverThePurchase: (least: Value) =>
      `That’s not enough to cover the purchase. It must be at least ${least}.`,
    enterTheRateAsA: 'Enter the rate as a percentage, like 24.',
    chooseTheDate: 'Choose a date.',
    itCantBeDueBefore: 'It can’t be due before the purchase.',
    thatDayHasntComeYet: 'That date is in the future.',
    enterTheExchangeRateLike: 'Enter an exchange rate, like 3.74.',
    theLastOneOf: (last: Value) => `, the last one of ${last}`,
    untilItsAnEstimateIt: (how: Value, lastMonth: Value) =>
      `${how}, until ${lastMonth}. This is an estimate: interest or insurance can change it. You’ll enter the actual amount when you pay.`,
    planCreated: 'Plan created.',
    installments: ['installment', 'installments'],
  },
});

export interface PlanDialogData {
  catalog: Catalog;
  plans: readonly InstallmentPlan[];
}

const MAX_COUNT = 120;
const countOf = (text: string) => (/^\d{1,3}$/.test(text.trim()) ? Number(text) : 0);

/** Una compra con tarjeta que se paga en cuotas. Enseña la cuota aproximada antes de guardar. */
@Component({
  selector: 'app-plan-dialog',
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
    <app-dialog-frame [heading]="t.newInstallmentPurchase" [busy]="form.busy()">
      <form class="form" [formRoot]="form.fields">
        <div class="pair">
          <app-field [label]="t.whatYouBought">
            <input
              appControl
              autocomplete="off"
              [placeholder]="t.eGPhone"
              [formField]="form.fields.description"
            />
          </app-field>
          <app-field [label]="t.card">
            <select appControl [formField]="form.fields.cardAccountId">
              @for (card of cards; track card.id) {
                <option [value]="card.id">{{ data.catalog.names.get(card.id) }}</option>
              }
            </select>
          </app-field>
          <app-field [label]="t.totalAmount + currency() + ')'">
            <input
              appControl
              inputmode="decimal"
              autocomplete="off"
              placeholder="0.00"
              [formField]="form.fields.principalAmount"
            />
          </app-field>
          <app-field [label]="t.numberOfInstallments">
            <input
              appControl
              inputmode="numeric"
              autocomplete="off"
              placeholder="6"
              [formField]="form.fields.installmentsCount"
            />
          </app-field>
        </div>
        <fieldset class="segmented">
          <legend>{{ t.interest }}</legend>
          <label>
            <input type="radio" value="NONE" [formField]="form.fields.interest" />
            <span>{{ t.noInterest }}</span>
          </label>
          <label>
            <input type="radio" value="SOME" [formField]="form.fields.interest" />
            <span>{{ t.withInterest }}</span>
          </label>
        </fieldset>
        @if (withInterest()) {
          <p class="hint">{{ t.enterOneOfTheTwo }}</p>
          <div class="pair">
            <app-field [label]="t.approximateInstallment">
              <input
                appControl
                inputmode="decimal"
                autocomplete="off"
                placeholder="0.00"
                [formField]="form.fields.estimatedInstallment"
              />
            </app-field>
            <app-field [label]="t.orTheAnnualRateTea">
              <input
                appControl
                inputmode="decimal"
                autocomplete="off"
                placeholder="24"
                [formField]="form.fields.annualRate"
              />
            </app-field>
          </div>
        }
        <app-field [label]="t.firstInstallment">
          <input appControl type="date" [formField]="form.fields.firstDueDate" />
        </app-field>
        <label class="check">
          <input type="checkbox" [formField]="form.fields.registerPurchase" />
          {{ t.alsoRecordThePurchaseOn }}
        </label>
        @if (form.model().registerPurchase) {
          <div class="pair">
            <app-field [label]="t.purchaseDate">
              <input appControl type="date" [formField]="form.fields.purchaseDate" />
            </app-field>
            <app-category-field
              [category]="form.fields.categoryId"
              [name]="form.fields.categoryName"
              [choices]="choices()"
            />
            @if (asksRate()) {
              <app-field [label]="t.exchangeRate + base + t.per1 + currency()">
                <input
                  appControl
                  inputmode="decimal"
                  autocomplete="off"
                  placeholder="0.00"
                  [formField]="form.fields.exchangeRate"
                />
              </app-field>
            }
          </div>
        } @else {
          <p class="hint">
            {{ t.onlyIfYouAlreadyRecorded }}
          </p>
        }
        @if (preview(); as shown) {
          <div class="preview" role="status">
            <p class="hint">{{ t.estimatedInstallment }}</p>
            <p class="big">≈ {{ shown.payment }}</p>
            <p class="hint">{{ shown.detail }}</p>
          </div>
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
          <app-submit-button [label]="t.createPlan" [busy]="form.busy()" [wait]="form.wait()" />
        </div>
      </form>
    </app-dialog-frame>
  `,
  styles: `
    .preview {
      padding: var(--space-3);
      border: 1px solid var(--color-border);
      border-radius: var(--radius-control);
      background: var(--color-page);
    }
    .big {
      font-size: var(--text-kpi);
      font-weight: 700;
    }
  `,
})
export class PlanDialog {
  protected readonly t = TEXT;
  private readonly api = inject(Api);
  private readonly toaster = inject(Toaster);
  private readonly transactions = inject(Transactions);
  private readonly dialog = inject<DialogRef<InstallmentPlan>>(DialogRef);
  private readonly workspace = inject(ActiveWorkspace).workspace();
  protected readonly data = inject<PlanDialogData>(DIALOG_DATA);

  protected readonly base = this.workspace?.baseCurrency ?? '';
  private readonly today = todayIn(this.workspace?.timezone ?? 'UTC');
  protected readonly cards = this.data.catalog.accounts.filter(
    ({ type, archived }) => type === 'CREDIT_CARD' && !archived,
  );
  private readonly categories = signal<readonly Category[]>(this.data.catalog.categories);
  protected readonly choices = computed(() => categoryChoices(this.categories(), 'EXPENSE'));
  private readonly once = new Once(this.data.plans, () =>
    firstValueFrom(this.api.invoke(listPlans)),
  );

  protected readonly form = apiForm({
    initial: {
      description: '',
      cardAccountId: this.cards.at(0)?.id ?? '',
      principalAmount: '',
      installmentsCount: '',
      interest: 'NONE',
      estimatedInstallment: '',
      annualRate: '',
      firstDueDate: this.usualDue(this.cards.at(0)?.id),
      registerPurchase: true,
      purchaseDate: this.today,
      categoryId: this.choices().length > 0 ? '' : NEW_CATEGORY,
      categoryName: '',
      exchangeRate: '',
    },
    rules: (path) => {
      required(path.description, { message: TEXT.enterWhatYouBought });
      maxLength(path.description, 120, { message: TEXT.useUpTo120Characters });
      positiveAmount(path.principalAmount, () => this.currency());
      validate(path.installmentsCount, ({ value }) =>
        countOf(value()) >= 1 && countOf(value()) <= MAX_COUNT
          ? undefined
          : { kind: 'count', message: TEXT.enterANumberFrom1(MAX_COUNT) },
      );
      optionalAmount(path.estimatedInstallment, () => this.currency());
      validate(path.estimatedInstallment, ({ value, valueOf }) => {
        if (valueOf(path.interest) === 'NONE') {
          return undefined;
        }
        const [given, rate] = [value().trim(), valueOf(path.annualRate).trim()];
        if (!given && !rate) {
          return { kind: 'required', message: TEXT.enterTheInstallmentOrThe };
        }
        if (given && rate) {
          return { kind: 'both', message: TEXT.leaveOnlyOneTheInstallment };
        }
        const [amount, total] = [parseAmount(given), parseAmount(valueOf(path.principalAmount))];
        const count = countOf(valueOf(path.installmentsCount));
        // La misma cuenta que el servidor: hacia abajo, en céntimos
        const least = total && count ? Math.floor((total * 100) / count + 1e-6) / 100 : 0;
        return given && amount !== null && amount < least
          ? {
              kind: 'low',
              message: TEXT.itDoesntCoverThePurchase(formatMoney(least, this.currency())),
            }
          : undefined;
      });
      validate(path.annualRate, ({ value, valueOf }) => {
        const rate = parseRate(value());
        return valueOf(path.interest) === 'SOME' && value().trim() && (!rate || rate > 1000)
          ? { kind: 'rate', message: TEXT.enterTheRateAsA }
          : undefined;
      });
      required(path.firstDueDate, { message: TEXT.chooseTheDate });
      validate(path.firstDueDate, ({ value, valueOf }) =>
        valueOf(path.registerPurchase) && value() && value() < valueOf(path.purchaseDate)
          ? { kind: 'before', message: TEXT.itCantBeDueBefore }
          : undefined,
      );
      validate(path.purchaseDate, ({ value, valueOf }) =>
        !valueOf(path.registerPurchase)
          ? undefined
          : !value()
            ? { kind: 'required', message: TEXT.chooseTheDate }
            : value() > this.today
              ? { kind: 'future', message: TEXT.thatDayHasntComeYet }
              : undefined,
      );
      categoryRules(path, () => this.form.model().registerPurchase);
      validate(path.exchangeRate, ({ value }) =>
        this.asksRate() && parseRate(value()) === null
          ? { kind: 'rate', message: TEXT.enterTheExchangeRateLike }
          : undefined,
      );
    },
    fieldOfCode: {
      AMOUNT_MUST_BE_POSITIVE: 'principalAmount',
      NOT_A_CREDIT_CARD: 'cardAccountId',
      CATEGORY_KIND_MISMATCH: 'categoryId',
      CATEGORY_NAME_TAKEN: 'categoryName',
      EXCHANGE_RATE_REQUIRED: 'exchangeRate',
    },
    send: () => this.save(),
  });

  protected readonly currency = computed(
    () =>
      this.cards.find(({ id }) => id === this.form.model().cardAccountId)?.currency ?? this.base,
  );
  protected readonly withInterest = computed(() => this.form.model().interest === 'SOME');
  /** El plan va en la moneda de la tarjeta; solo la compra que se anota necesita pasarse a la del espacio. */
  protected readonly asksRate = computed(
    () => this.form.model().registerPurchase && this.currency() !== this.base,
  );
  protected readonly preview = computed(() => {
    const value = this.form.model();
    const total = parseAmount(value.principalAmount);
    const count = countOf(value.installmentsCount);
    if (!total || count < 1 || count > MAX_COUNT || !value.firstDueDate) {
      return null;
    }
    const given = this.withInterest() ? parseAmount(value.estimatedInstallment) : null;
    const rate = this.withInterest() ? parseRate(value.annualRate) : null;
    if (this.withInterest() && !given && !rate) {
      return null;
    }
    const money = (amount: number) => formatMoney(amount, this.currency());
    const { payment, last } = given
      ? { payment: given, last: undefined }
      : estimate(total, count, this.currency(), (rate ?? 0) / 100);
    const lastMonth = addMonths(value.firstDueDate.slice(0, 7), count - 1);
    const how =
      count === 1
        ? counted(1, TEXT.installments)
        : counted(count, TEXT.installments) +
          (last !== undefined && last !== payment ? TEXT.theLastOneOf(money(last)) : '');
    return {
      payment: money(payment),
      detail: TEXT.untilItsAnEstimateIt(how, inSentence(formatDate(lastMonth, 'month'))),
    };
  });
  /** Lo que se propuso, para no pisar lo que escriba la persona. */
  private proposed = { due: this.form.model().firstDueDate, rate: '' };

  constructor() {
    effect(() => {
      const { cardAccountId, purchaseDate } = this.form.model();
      const due = this.usualDue(cardAccountId);
      const rate = this.asksRate()
        ? rateText(suggestedRate(this.data.catalog.rates, this.currency(), this.base, purchaseDate))
        : '';
      untracked(() => {
        const before = this.proposed;
        if (before.due === due && before.rate === rate) {
          return;
        }
        this.proposed = { due, rate };
        this.form.model.update((value) => ({
          ...value,
          firstDueDate: value.firstDueDate === before.due ? due : value.firstDueDate,
          exchangeRate: value.exchangeRate === before.rate ? rate : value.exchangeRate,
        }));
      });
    });
  }

  /** El día de pago de la tarjeta, el mes que viene. */
  private usualDue(cardId: string | undefined): string {
    const day = this.cards.find(({ id }) => id === cardId)?.dueDay ?? Number(this.today.slice(8));
    return dayOf(addMonths(this.today.slice(0, 7), 1), day);
  }

  private async save(): Promise<void> {
    if (this.form.model().registerPurchase && this.form.model().categoryId === NEW_CATEGORY) {
      const { categoryName } = this.form.model();
      const chosen = await categoryNamed(this.api, this.categories(), 'EXPENSE', categoryName);
      // Queda elegida: si después falla el plan, al reintentar no se crea otra vez
      this.categories.update((all) => [...all.filter(({ id }) => id !== chosen.id), chosen]);
      this.form.model.update((value) => ({ ...value, categoryId: chosen.id, categoryName: '' }));
    }
    const { purchaseDate, exchangeRate } = this.form.model();
    const rate = this.asksRate() ? parseRate(exchangeRate) : null;
    const body = { ...this.body(), exchangeRate: rate ?? undefined };
    const plan = await this.transactions.creating(
      this.once.create(
        () => firstValueFrom(this.api.invoke(createPlan, { body })),
        (one) =>
          one.description === body.description &&
          one.cardAccountId === body.cardAccountId &&
          one.principalAmount === body.principalAmount &&
          one.installmentsCount === body.installmentsCount &&
          one.firstDueDate === body.firstDueDate,
      ),
    );
    if (rate) {
      const known = { fromCurrency: this.currency(), toCurrency: this.base, rate };
      const { rates } = this.data.catalog;
      await rememberRate(this.api, rates, { ...known, date: purchaseDate }, this.today);
    }
    this.toaster.show(TEXT.planCreated);
    this.transactions.notify();
    this.dialog.close(plan);
  }

  private body(): InstallmentPlanInput {
    const value = this.form.model();
    const rate = this.withInterest() ? parseRate(value.annualRate) : null;
    const given = this.withInterest() ? parseAmount(value.estimatedInstallment) : null;
    return {
      description: value.description.trim(),
      cardAccountId: value.cardAccountId,
      principalAmount: parseAmount(value.principalAmount) ?? 0,
      installmentsCount: countOf(value.installmentsCount),
      firstDueDate: value.firstDueDate,
      interestType: rate ? 'RATE' : 'NONE',
      ...(rate ? { annualRate: Number((rate / 100).toFixed(8)) } : {}),
      ...(given ? { estimatedInstallment: given } : {}),
      registerPurchase: value.registerPurchase,
      ...(value.registerPurchase
        ? { categoryId: value.categoryId, purchaseDate: value.purchaseDate }
        : {}),
    };
  }

  protected cancel(): void {
    if (!this.form.busy()) {
      this.dialog.close();
    }
  }
}
