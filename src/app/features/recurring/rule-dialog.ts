import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { FormField, FormRoot, maxLength, required, validate } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { positiveAmount } from '../../core/forms/amount-rules';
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
import { Transactions } from '../../core/transactions/transactions';
import { ActiveWorkspace } from '../../core/workspace/active-workspace';
import { Api } from '../../shared/api/api';
import { createRule, listRules, updateRule } from '../../shared/api/functions';
import { Category, RecurringRule, RecurringRuleInput } from '../../shared/api/models';
import { amountText, parseAmount } from '../../shared/format/amounts';
import { formatDate, todayIn } from '../../shared/format/dates';
import { DialogFrame } from '../../shared/ui/dialog-frame';
import { ErrorMessage } from '../../shared/ui/error-message';
import { Control, Field } from '../../shared/ui/field';
import { SubmitButton } from '../../shared/ui/submit-button';
import { Toaster } from '../../shared/ui/toast';

export interface RuleDialogData {
  catalog: Catalog;
  rules: readonly RecurringRule[];
  /** El que se edita. Sin él se crea uno. */
  rule?: RecurringRule;
}

/** Un gasto o ingreso que se repite cada mes. */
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
    <app-dialog-frame [heading]="rule ? 'Editar fijo' : 'Nuevo fijo'" [busy]="form.busy()">
      <form class="form" [formRoot]="form.fields">
        <fieldset class="segmented">
          <legend>Tipo</legend>
          <label>
            <input type="radio" value="EXPENSE" [formField]="form.fields.type" />
            <span>Egreso</span>
          </label>
          <label>
            <input type="radio" value="INCOME" [formField]="form.fields.type" />
            <span>Ingreso</span>
          </label>
        </fieldset>
        <div class="pair">
          <app-field label="Nombre">
            <input
              appControl
              autocomplete="off"
              [placeholder]="income() ? 'Ej.: Sueldo' : 'Ej.: Internet'"
              [formField]="form.fields.name"
            />
          </app-field>
          <app-field [label]="'Monto (' + currency() + ')'">
            <input
              appControl
              inputmode="decimal"
              autocomplete="off"
              placeholder="0.00"
              [formField]="form.fields.amount"
            />
          </app-field>
          <app-field label="Cuenta">
            <select appControl [formField]="form.fields.accountId">
              @for (account of accounts; track account.id) {
                <option [value]="account.id">{{ data.catalog.names.get(account.id) }}</option>
              }
            </select>
          </app-field>
          <app-field label="Día del mes">
            <input
              appControl
              inputmode="numeric"
              autocomplete="off"
              placeholder="15"
              [formField]="form.fields.dayOfMonth"
            />
          </app-field>
          <app-category-field
            [category]="form.fields.categoryId"
            [name]="form.fields.categoryName"
            [choices]="choices()"
          />
        </div>
        @if (shortMonths()) {
          <p class="hint">En los meses más cortos será el último día.</p>
        }
        <fieldset class="segmented">
          <legend>Cuando llegue el día</legend>
          <label>
            <input type="radio" value="ASK" [formField]="form.fields.mode" />
            <span>Dejarlo pendiente</span>
          </label>
          <label>
            <input type="radio" value="AUTO" [formField]="form.fields.mode" />
            <span>Anotarlo solo</span>
          </label>
        </fieldset>
        <p class="notice">
          @if (form.model().mode === 'ASK') {
            <strong>Tú confirmas:</strong> sale en Pendientes del Resumen y no cambia tus saldos
            hasta que lo marques como {{ income() ? 'recibido' : 'pagado' }}. Mejor si el monto
            varía, como la luz.
          } @else {
            <strong>Se anota solo ese día</strong>
            {{
              income()
                ? 'y sube tu saldo, sin preguntarte.'
                : 'y baja tu saldo, sin preguntarte. No comprueba si la cuenta tiene ese dinero.'
            }}
          }
        </p>
        @if (missingRate()) {
          <p class="notice" role="status">
            <strong>Falta el tipo de cambio de {{ currency() }} a {{ base }}:</strong> sin él no se
            podrá anotar. Se guarda al registrar cualquier movimiento con esa cuenta.
          </p>
        }
        <div class="pair">
          <app-field label="Empieza">
            <input appControl type="date" [formField]="form.fields.startDate" />
          </app-field>
          <app-field label="Termina (opcional)">
            <input appControl type="date" [formField]="form.fields.endDate" />
          </app-field>
        </div>
        @if (rule) {
          <p class="hint">Lo ya anotado no cambia: vale desde el próximo.</p>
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
          <app-submit-button
            [label]="rule ? 'Guardar cambios' : 'Guardar'"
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
  private readonly api = inject(Api);
  private readonly toaster = inject(Toaster);
  private readonly transactions = inject(Transactions);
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
      required(path.name, { message: 'Escribe un nombre.' });
      maxLength(path.name, 80, { message: 'Usa hasta 80 caracteres.' });
      positiveAmount(path.amount);
      required(path.accountId, { message: 'Elige una cuenta.' });
      categoryRules(path);
      validate(path.dayOfMonth, ({ value }) =>
        /^([1-9]|[12]\d|3[01])$/.test(value().trim())
          ? undefined
          : { kind: 'day', message: 'Escribe un día del 1 al 31.' },
      );
      required(path.startDate, { message: 'Elige la fecha.' });
      validate(path.endDate, ({ value, valueOf }) =>
        value() && value() < valueOf(path.startDate)
          ? { kind: 'before', message: 'No puede terminar antes de empezar.' }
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
      dayOfMonth: rule?.dayOfMonth.toString() ?? '',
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
            one.dayOfMonth === body.dayOfMonth,
        );
    this.toaster.show(this.outcome(saved));
    this.transactions.notify();
    this.dialog.close();
  }

  /** Lo que ya toca lo anota el servidor un poco después, no al guardar. */
  private outcome({ nextRun }: RecurringRule): string {
    return !nextRun
      ? 'Guardado.'
      : nextRun <= this.today
        ? 'Guardado. Ya sale en el Resumen y en Semana.'
        : `Guardado. El próximo es el ${formatDate(nextRun, 'short')}.`;
  }

  private body(): RecurringRuleInput {
    const value = this.form.model();
    return {
      type: this.kind(),
      name: value.name.trim(),
      amount: parseAmount(value.amount) ?? 0,
      accountId: value.accountId,
      categoryId: value.categoryId,
      dayOfMonth: Number(value.dayOfMonth),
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
