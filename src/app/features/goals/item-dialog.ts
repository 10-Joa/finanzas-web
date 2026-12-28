import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, computed, inject } from '@angular/core';
import { FormField, FormRoot, maxLength, required } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { positiveAmount } from '../../core/forms/amount-rules';
import { apiForm } from '../../core/forms/api-form';
import { Once } from '../../core/http/once';
import { Transactions } from '../../core/transactions/transactions';
import { Api } from '../../shared/api/api';
import { createGoalItem, listGoalItems, updateGoalItem } from '../../shared/api/functions';
import { Goal, GoalItem } from '../../shared/api/models';
import { amountText, parseAmount } from '../../shared/format/amounts';
import { formatMoney } from '../../shared/format/money';
import { DialogFrame } from '../../shared/ui/dialog-frame';
import { ErrorMessage } from '../../shared/ui/error-message';
import { Control, Field } from '../../shared/ui/field';
import { SubmitButton } from '../../shared/ui/submit-button';
import { Toaster } from '../../shared/ui/toast';
import { itemsTotal } from './goal';
import { Value, texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    editExpense: 'Editar gasto',
    addExpense: 'Agregar gasto',
    whatFor: '¿En qué?',
    eGTickets: 'Ej.: Pasajes',
    amount: 'Monto (',
    cancel: 'Cancelar',
    saveChanges: 'Guardar cambios',
    add: 'Agregar',
    enterWhatItWillGo: 'Escribe en qué se irá.',
    useUpTo120Characters: 'Usa hasta 120 caracteres.',
    yourGoalHasNoAmount: (part: Value) =>
      `Tu meta no tiene un monto escrito: vale la suma de sus gastos${part}.`,
    withThisOneYourExpenses: (sum: Value, targetAmount: Value, targetAmount2: Value) =>
      `Con este, tus gastos suman ${sum}: ${targetAmount} más que tu meta de ${targetAmount2}. Puedes guardarlo igual.`,
    itsAPartOfYour: (part: Value, sum: Value, targetAmount: Value) =>
      `Es una parte de tu meta: no la cambia. ${part} ${sum} sin repartir de ${targetAmount}.`,
    thereWouldBe: 'Quedarían',
    thereAre: 'Quedan',
    changesSaved: 'Cambios guardados.',
    expenseAdded: 'Gasto agregado.',
    withThisOne: (sum: Value) => `, ${sum} con este`,
  },
  en: {
    editExpense: 'Edit expense',
    addExpense: 'Add expense',
    whatFor: 'What’s it for?',
    eGTickets: 'e.g., Tickets',
    amount: 'Amount (',
    cancel: 'Cancel',
    saveChanges: 'Save changes',
    add: 'Add',
    enterWhatItWillGo: 'Enter what it’s for.',
    useUpTo120Characters: 'Use up to 120 characters.',
    yourGoalHasNoAmount: (part: Value) =>
      `Your goal doesn’t have its own amount: it’s the total of its expenses${part}.`,
    withThisOneYourExpenses: (sum: Value, targetAmount: Value, targetAmount2: Value) =>
      `With this one, your expenses add up to ${sum}, ${targetAmount} over your ${targetAmount2} goal. You can still save it.`,
    itsAPartOfYour: (part: Value, sum: Value, targetAmount: Value) =>
      `It’s part of your goal and doesn’t change it. ${part} ${sum} of ${targetAmount} left to assign.`,
    thereWouldBe: 'You’d have',
    thereAre: 'You have',
    changesSaved: 'Changes saved.',
    expenseAdded: 'Expense added.',
    withThisOne: (sum: Value) => `, ${sum} with this one`,
  },
});

export interface ItemDialogData {
  goal: Goal;
  items: readonly GoalItem[];
  /** El que se edita. Sin él se agrega uno. */
  item?: GoalItem;
}

/** En qué se irá el dinero de la meta: una parte de su monto. */
@Component({
  selector: 'app-goal-item-dialog',
  imports: [Control, DialogFrame, ErrorMessage, Field, FormField, FormRoot, SubmitButton],
  template: `
    <app-dialog-frame [heading]="item ? t.editExpense : t.addExpense" [busy]="form.busy()">
      <form class="form" [formRoot]="form.fields">
        <div class="pair">
          <app-field [label]="t.whatFor">
            <input
              appControl
              autocomplete="off"
              [placeholder]="t.eGTickets"
              [formField]="form.fields.name"
            />
          </app-field>
          <app-field [label]="t.amount + goal.currency + ')'">
            <input
              appControl
              inputmode="decimal"
              autocomplete="off"
              placeholder="0.00"
              [formField]="form.fields.amount"
            />
          </app-field>
        </div>
        <p class="notice" [class.warning]="share().over" aria-live="polite">{{ share().says }}</p>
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
            [label]="item ? t.saveChanges : t.add"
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
export class ItemDialog {
  protected readonly t = TEXT;
  private readonly api = inject(Api);
  private readonly toaster = inject(Toaster);
  private readonly transactions = inject(Transactions);
  private readonly dialog = inject<DialogRef>(DialogRef);
  private readonly data = inject<ItemDialogData>(DIALOG_DATA);
  protected readonly goal = this.data.goal;
  protected readonly item = this.data.item;
  private readonly once = new Once(this.data.items, () =>
    firstValueFrom(this.api.invoke(listGoalItems, { goalId: this.goal.id })),
  );

  protected readonly form = apiForm({
    initial: {
      name: this.item?.name ?? '',
      amount: amountText(this.item?.amount, this.goal.currency),
    },
    rules: (path) => {
      required(path.name, { message: TEXT.enterWhatItWillGo });
      maxLength(path.name, 120, { message: TEXT.useUpTo120Characters });
      positiveAmount(path.amount, () => this.goal.currency);
    },
    send: () => this.save(),
  });

  /** Es una parte del monto de la meta: dice cuánto queda sin repartir, y si se pasa. */
  protected readonly share = computed(() => {
    const { targetAmount, targetFromItems, currency } = this.goal;
    const money = (value: number) => formatMoney(value, currency);
    const amount = parseAmount(this.form.model().amount) ?? 0;
    const sum = Math.round((itemsTotal(this.data.items, this.item?.id) + amount) * 100) / 100;
    if (!targetAmount || targetFromItems) {
      return {
        over: false,
        says: TEXT.yourGoalHasNoAmount(amount ? TEXT.withThisOne(money(sum)) : ''),
      };
    }
    const over = sum > targetAmount;
    return {
      over,
      says: over
        ? TEXT.withThisOneYourExpenses(money(sum), money(sum - targetAmount), money(targetAmount))
        : TEXT.itsAPartOfYour(
            amount ? TEXT.thereWouldBe : TEXT.thereAre,
            money(targetAmount - sum),
            money(targetAmount),
          ),
    };
  });

  private async save(): Promise<void> {
    const { goal, item } = this;
    const goalId = goal.id;
    const value = this.form.model();
    const body = { name: value.name.trim(), amount: parseAmount(value.amount) ?? 0 };
    if (item) {
      await firstValueFrom(this.api.invoke(updateGoalItem, { goalId, itemId: item.id, body }));
    } else {
      await this.once.create(
        () => firstValueFrom(this.api.invoke(createGoalItem, { goalId, body })),
        (one) => one.name === body.name && one.amount === body.amount,
      );
    }
    this.toaster.show(item ? TEXT.changesSaved : TEXT.expenseAdded);
    this.transactions.notify();
    this.dialog.close();
  }

  protected cancel(): void {
    if (!this.form.busy()) {
      this.dialog.close();
    }
  }
}
