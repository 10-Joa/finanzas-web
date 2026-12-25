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
import { addMonths, dayOf, formatDate, todayIn } from '../../shared/format/dates';
import { formatMoney } from '../../shared/format/money';
import { DialogFrame } from '../../shared/ui/dialog-frame';
import { ErrorMessage } from '../../shared/ui/error-message';
import { Control, Field } from '../../shared/ui/field';
import { SubmitButton } from '../../shared/ui/submit-button';
import { Toaster } from '../../shared/ui/toast';
import { estimate } from './schedule';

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
    <app-dialog-frame heading="Nueva compra en cuotas" [busy]="form.busy()">
      <form class="form" [formRoot]="form.fields">
        <div class="pair">
          <app-field label="Qué compraste">
            <input
              appControl
              autocomplete="off"
              placeholder="Ej.: Celular"
              [formField]="form.fields.description"
            />
          </app-field>
          <app-field label="Tarjeta">
            <select appControl [formField]="form.fields.cardAccountId">
              @for (card of cards; track card.id) {
                <option [value]="card.id">{{ data.catalog.names.get(card.id) }}</option>
              }
            </select>
          </app-field>
          <app-field [label]="'Monto total (' + currency() + ')'">
            <input
              appControl
              inputmode="decimal"
              autocomplete="off"
              placeholder="0.00"
              [formField]="form.fields.principalAmount"
            />
          </app-field>
          <app-field label="N.º de cuotas">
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
          <legend>Interés</legend>
          <label>
            <input type="radio" value="NONE" [formField]="form.fields.interest" />
            <span>Sin interés</span>
          </label>
          <label>
            <input type="radio" value="SOME" [formField]="form.fields.interest" />
            <span>Con interés</span>
          </label>
        </fieldset>
        @if (withInterest()) {
          <p class="hint">Escribe uno de los dos. Lo más fácil es la cuota que te dijo el banco.</p>
          <div class="pair">
            <app-field label="Cuota aproximada">
              <input
                appControl
                inputmode="decimal"
                autocomplete="off"
                placeholder="0.00"
                [formField]="form.fields.estimatedInstallment"
              />
            </app-field>
            <app-field label="O la tasa anual (TEA, %)">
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
        <app-field label="Primera cuota">
          <input appControl type="date" [formField]="form.fields.firstDueDate" />
        </app-field>
        <label class="check">
          <input type="checkbox" [formField]="form.fields.registerPurchase" />
          Anotar también la compra en la tarjeta
        </label>
        @if (form.model().registerPurchase) {
          <div class="pair">
            <app-field label="Fecha de la compra">
              <input appControl type="date" [formField]="form.fields.purchaseDate" />
            </app-field>
            <app-category-field
              [category]="form.fields.categoryId"
              [name]="form.fields.categoryName"
              [choices]="choices()"
            />
            @if (asksRate()) {
              <app-field [label]="'Tipo de cambio: ' + base + ' por 1 ' + currency()">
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
            Solo si ya la anotaste, o si ya está dentro de la deuda con la que creaste la tarjeta.
          </p>
        }
        @if (preview(); as shown) {
          <div class="preview" role="status">
            <p class="hint">Cuota estimada</p>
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
            Cancelar
          </button>
          <app-submit-button label="Crear plan" [busy]="form.busy()" [wait]="form.wait()" />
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
      required(path.description, { message: 'Escribe qué compraste.' });
      maxLength(path.description, 120, { message: 'Usa hasta 120 caracteres.' });
      positiveAmount(path.principalAmount);
      validate(path.installmentsCount, ({ value }) =>
        countOf(value()) >= 1 && countOf(value()) <= MAX_COUNT
          ? undefined
          : { kind: 'count', message: `Escribe un número del 1 al ${MAX_COUNT}.` },
      );
      optionalAmount(path.estimatedInstallment);
      validate(path.estimatedInstallment, ({ value, valueOf }) => {
        if (valueOf(path.interest) === 'NONE') {
          return undefined;
        }
        const [given, rate] = [value().trim(), valueOf(path.annualRate).trim()];
        if (!given && !rate) {
          return { kind: 'required', message: 'Escribe la cuota o la tasa anual.' };
        }
        if (given && rate) {
          return { kind: 'both', message: 'Deja solo uno: la cuota o la tasa.' };
        }
        const [amount, total] = [parseAmount(given), parseAmount(valueOf(path.principalAmount))];
        const count = countOf(valueOf(path.installmentsCount));
        // La misma cuenta que el servidor: hacia abajo, en céntimos
        const least = total && count ? Math.floor((total * 100) / count + 1e-6) / 100 : 0;
        return given && amount !== null && amount < least
          ? {
              kind: 'low',
              message: `No cubre la compra: debe ser al menos ${formatMoney(least, this.currency())}.`,
            }
          : undefined;
      });
      validate(path.annualRate, ({ value, valueOf }) => {
        const rate = parseRate(value());
        return valueOf(path.interest) === 'SOME' && value().trim() && (!rate || rate > 1000)
          ? { kind: 'rate', message: 'Escribe la tasa en porcentaje, como 24.' }
          : undefined;
      });
      required(path.firstDueDate, { message: 'Elige la fecha.' });
      validate(path.firstDueDate, ({ value, valueOf }) =>
        valueOf(path.registerPurchase) && value() && value() < valueOf(path.purchaseDate)
          ? { kind: 'before', message: 'No puede vencer antes de la compra.' }
          : undefined,
      );
      validate(path.purchaseDate, ({ value, valueOf }) =>
        !valueOf(path.registerPurchase)
          ? undefined
          : !value()
            ? { kind: 'required', message: 'Elige la fecha.' }
            : value() > this.today
              ? { kind: 'future', message: 'Ese día aún no llega.' }
              : undefined,
      );
      categoryRules(path, () => this.form.model().registerPurchase);
      validate(path.exchangeRate, ({ value }) =>
        this.asksRate() && parseRate(value()) === null
          ? { kind: 'rate', message: 'Escribe el tipo de cambio, como 3.74.' }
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
        ? '1 cuota'
        : `${count} cuotas${last !== undefined && last !== payment ? `, la última de ${money(last)}` : ''}`;
    return {
      payment: money(payment),
      detail: `${how}, hasta ${formatDate(lastMonth, 'month').toLowerCase()}. Es un estimado: puede variar por desgravamen o intereses; al pagar anotas el monto real.`,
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
    const value = this.form.model();
    const rate = parseRate(value.exchangeRate);
    if (this.asksRate() && rate) {
      // El contrato no lo pide al crear el plan: el servidor usa el último guardado
      const known = { fromCurrency: this.currency(), toCurrency: this.base, rate };
      const { rates } = this.data.catalog;
      await rememberRate(this.api, rates, { ...known, date: value.purchaseDate }, this.today);
    }
    const body = this.body();
    const plan = await this.once.create(
      () => firstValueFrom(this.api.invoke(createPlan, { body })),
      (one) =>
        one.description === body.description &&
        one.cardAccountId === body.cardAccountId &&
        one.principalAmount === body.principalAmount &&
        one.installmentsCount === body.installmentsCount &&
        one.firstDueDate === body.firstDueDate,
    );
    this.toaster.show('Plan creado.');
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
