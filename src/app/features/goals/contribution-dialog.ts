import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, computed, inject } from '@angular/core';
import { FormField, FormRoot, maxLength, required, validate } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { positiveAmount } from '../../core/forms/amount-rules';
import { apiForm } from '../../core/forms/api-form';
import { Catalog } from '../../core/transactions/catalog';
import { SaveAttempt, shortMessage, shortOf } from '../../core/transactions/entry';
import { exchanging } from '../../core/transactions/exchange';
import { rememberRate } from '../../core/transactions/remember-rate';
import { Transactions } from '../../core/transactions/transactions';
import { ActiveWorkspace } from '../../core/workspace/active-workspace';
import { Api } from '../../shared/api/api';
import { addContribution, deleteContribution, updateGoal } from '../../shared/api/functions';
import { Contribution, ContributionInput, Goal } from '../../shared/api/models';
import { amountText, parseAmount, parseRate } from '../../shared/format/amounts';
import { todayIn } from '../../shared/format/dates';
import { formatMoney } from '../../shared/format/money';
import { DialogFrame } from '../../shared/ui/dialog-frame';
import { ErrorMessage } from '../../shared/ui/error-message';
import { Control, Field } from '../../shared/ui/field';
import { SubmitButton } from '../../shared/ui/submit-button';
import { Toaster } from '../../shared/ui/toast';
import { after, statusOf, toInput } from './goal';
import { savingsAccounts } from './savings-accounts';
import { Value, texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    amount: 'Monto (',
    date: 'Fecha',
    howDoYouWantTo: '¿Cómo lo registras?',
    moveMoney: 'Mover dinero',
    justNoteItDown: 'Solo apuntarlo',
    from: 'Desde',
    to: 'Hacia',
    exchangeRate: 'Tipo de cambio: ',
    per1: ' por 1 ',
    noteOptional: 'Nota (opcional)',
    eGIBoughtThe: 'Ej.: Compré los pasajes',
    eGDecemberContribution: 'Ej.: Aporte de diciembre',
    cancel: 'Cancelar',
    saveChanges: 'Guardar cambios',
    withdraw: 'Retirar',
    saveContribution: 'Guardar aporte',
    withdrawFromTheGoal: 'Retirar de la meta',
    addContribution: 'Agregar aporte',
    youHave: (saved: Value) => `Llevas ${saved}`,
    chooseTheDate: 'Elige la fecha.',
    thatDayHasntComeYet: 'Ese día aún no llega.',
    chooseAnAccountOtherThan: 'Elige una cuenta distinta de la otra.',
    enterTheExchangeRateLike: 'Escribe el tipo de cambio, como 3.74.',
    useUpTo500Characters: 'Usa hasta 500 caracteres.',
    youllReceive: 'Entrarán',
    youllTakeOut: 'Saldrán',
    theMoneyGoesBackTo:
      'El dinero vuelve a la cuenta que elijas. Es un traspaso: no cuenta como ingreso.',
    theMoneyGoesToYour:
      'El dinero pasa a tu cuenta de ahorro. Es un traspaso: no cuenta como gasto, y lo verás en Semana.',
    toMoveMoneyYouNeed: (currency: Value) =>
      ` Para mover dinero necesitas otra cuenta, y que la del ahorro esté en ${currency}.`,
    itDoesntChangeYourAccount: (reason: Value) =>
      `No cambia el saldo de tus cuentas: solo lo suma o lo resta en la meta.${reason}`,
    withThisYouReachYour: ' ¡Con esto llegas a tu meta!',
    toGo: (remaining: Value) => ` Faltarán ${remaining}.`,
    youllHave: (saved: Value, of: Value, part: Value) => `Quedarás con ${saved}${of}.${part}`,
    withThatAmountTheGoal:
      'Con ese monto la meta quedaría en menos de cero por sus retiros. Elimina antes el que sobra.',
    thisGoalHasYouCant: (saved: Value) => `En esta meta hay ${saved}: no puedes retirar más.`,
    changesSaved: 'Cambios guardados.',
    withdrawalSaved: 'Retiro guardado.',
    goalAchieved: '¡Meta lograda!',
    contributionSaved: 'Aporte guardado.',
    editWithdrawal: 'Editar retiro',
    editContribution: 'Editar aporte',
    ofTarget: (target: Value, percent: Value) => ` de ${target} (${percent} %)`,
  },
  en: {
    amount: 'Amount (',
    date: 'Date',
    howDoYouWantTo: 'How do you want to add it?',
    moveMoney: 'Move money',
    justNoteItDown: 'Just keep track',
    from: 'From',
    to: 'To',
    exchangeRate: 'Exchange rate: ',
    per1: ' per 1 ',
    noteOptional: 'Note (optional)',
    eGIBoughtThe: 'e.g., I bought the tickets',
    eGDecemberContribution: 'e.g., December contribution',
    cancel: 'Cancel',
    saveChanges: 'Save changes',
    withdraw: 'Withdraw',
    saveContribution: 'Save contribution',
    withdrawFromTheGoal: 'Withdraw from goal',
    addContribution: 'Add contribution',
    youHave: (saved: Value) => `You have ${saved}`,
    chooseTheDate: 'Choose a date.',
    thatDayHasntComeYet: 'That date is in the future.',
    chooseAnAccountOtherThan: 'Choose a different account.',
    enterTheExchangeRateLike: 'Enter an exchange rate, like 3.74.',
    useUpTo500Characters: 'Use up to 500 characters.',
    youllReceive: 'You’ll receive',
    youllTakeOut: 'You’ll take out',
    theMoneyGoesBackTo:
      'The money goes back to the account you choose. It’s a transfer, so it doesn’t count as income.',
    theMoneyGoesToYour:
      'The money goes to your savings account. It’s a transfer, so it doesn’t count as an expense. You’ll see it in Week.',
    toMoveMoneyYouNeed: (currency: Value) =>
      ` To move money, you need another account, and your savings account must be in ${currency}.`,
    itDoesntChangeYourAccount: (reason: Value) =>
      `This only changes the goal, not your account balances.${reason}`,
    withThisYouReachYour: ' That gets you to your goal!',
    toGo: (remaining: Value) => ` ${remaining} to go.`,
    youllHave: (saved: Value, of: Value, part: Value) => `You’ll have ${saved}${of}.${part}`,
    withThatAmountTheGoal:
      'That amount would take the goal below zero because of its withdrawals. Delete the extra withdrawal first.',
    thisGoalHasYouCant: (saved: Value) =>
      `This goal has ${saved}. You can’t withdraw more than that.`,
    changesSaved: 'Changes saved.',
    withdrawalSaved: 'Withdrawal saved.',
    goalAchieved: 'Goal achieved!',
    contributionSaved: 'Contribution saved.',
    editWithdrawal: 'Edit withdrawal',
    editContribution: 'Edit contribution',
    ofTarget: (target: Value, percent: Value) => ` of ${target} (${percent}%)`,
  },
});

export interface ContributionDialogData {
  goal: Goal;
  catalog: Catalog;
  /** Sacar dinero de la meta en vez de ponerlo. */
  withdraw?: boolean;
  /** El apunte que se corrige. Los que movieron dinero se editan como movimiento. */
  original?: Contribution;
}

/** Poner dinero en una meta, o retirarlo: moviéndolo entre cuentas o solo apuntándolo. */
@Component({
  selector: 'app-contribution-dialog',
  imports: [Control, DialogFrame, ErrorMessage, Field, FormField, FormRoot, SubmitButton],
  template: `
    <app-dialog-frame [heading]="heading" [busy]="form.busy()">
      <form class="form" [formRoot]="form.fields">
        <p class="hint">{{ goal.name }} · {{ saved }}</p>
        <div class="pair">
          <app-field [label]="t.amount + goal.currency + ')'">
            <input
              appControl
              inputmode="decimal"
              autocomplete="off"
              placeholder="0.00"
              [formField]="form.fields.amount"
            />
          </app-field>
          <app-field [label]="t.date">
            <input appControl type="date" [formField]="form.fields.date" />
          </app-field>
        </div>
        @if (!original) {
          <fieldset class="segmented">
            <legend>{{ t.howDoYouWantTo }}</legend>
            <label>
              <input
                type="radio"
                name="contribution-kind"
                [checked]="moves()"
                [disabled]="!canMove"
                (change)="move(true)"
              />
              <span>{{ t.moveMoney }}</span>
            </label>
            <label>
              <input
                type="radio"
                name="contribution-kind"
                [checked]="!moves()"
                (change)="move(false)"
              />
              <span>{{ t.justNoteItDown }}</span>
            </label>
          </fieldset>
        }
        <p class="notice">{{ meaning() }}</p>
        @if (moves()) {
          <div class="pair">
            <app-field [label]="t.from">
              <select appControl [formField]="form.fields.fromAccountId">
                @for (account of withdraw ? savings : others; track account.id) {
                  <option [value]="account.id">{{ data.catalog.names.get(account.id) }}</option>
                }
              </select>
            </app-field>
            <app-field [label]="t.to">
              <select appControl [formField]="form.fields.toAccountId">
                @for (account of withdraw ? others : savings; track account.id) {
                  <option [value]="account.id">{{ data.catalog.names.get(account.id) }}</option>
                }
              </select>
            </app-field>
            @if (change.asked(); as rate) {
              <app-field [label]="t.exchangeRate + rate.to + t.per1 + rate.from">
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
          @if (converted(); as text) {
            <p class="hint">{{ text }}</p>
          }
        }
        <app-field [label]="t.noteOptional">
          <input
            appControl
            autocomplete="off"
            [placeholder]="withdraw ? t.eGIBoughtThe : t.eGDecemberContribution"
            [formField]="form.fields.note"
          />
        </app-field>
        <p class="notice" [hidden]="!outcome()" aria-live="polite">{{ outcome() }}</p>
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
            [label]="original ? t.saveChanges : withdraw ? t.withdraw : t.saveContribution"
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
    input:disabled + span {
      opacity: 0.55;
    }
  `,
})
export class ContributionDialog {
  protected readonly t = TEXT;
  private readonly api = inject(Api);
  private readonly toaster = inject(Toaster);
  private readonly transactions = inject(Transactions);
  /** Devuelve `true` si se guardó. */
  private readonly dialog = inject<DialogRef<boolean>>(DialogRef);
  private readonly workspace = inject(ActiveWorkspace).workspace();
  protected readonly data = inject<ContributionDialogData>(DIALOG_DATA);
  protected readonly goal = this.data.goal;
  protected readonly original = this.data.original;
  protected readonly withdraw = this.original
    ? this.original.amount < 0
    : (this.data.withdraw ?? false);
  protected readonly heading = this.original
    ? this.withdraw
      ? TEXT.editWithdrawal
      : TEXT.editContribution
    : this.withdraw
      ? TEXT.withdrawFromTheGoal
      : TEXT.addContribution;
  private readonly money = (amount: number) => formatMoney(amount, this.goal.currency);
  protected readonly saved = TEXT.youHave(this.money(this.goal.saved));
  private readonly today = todayIn(this.workspace?.timezone ?? 'UTC');

  /** Donde se guarda: la cuenta de la meta o, si no tiene, cualquiera en su moneda. */
  protected readonly savings = this.savingsOfGoal();
  protected readonly others = this.otherAccounts();
  /** Hacen falta dos cuentas distintas. */
  protected readonly canMove = this.savings.some(({ id }) =>
    this.others.some((other) => other.id !== id),
  );
  private readonly attempt = new SaveAttempt();

  protected readonly form = apiForm({
    initial: {
      amount: this.original ? amountText(Math.abs(this.original.amount), this.goal.currency) : '',
      date: this.original?.date ?? this.today,
      moves: this.canMove && !this.original,
      ...this.firstAccounts(),
      exchangeRate: '',
      note: this.original?.note ?? '',
    },
    rules: (path) => {
      positiveAmount(path.amount, () => this.goal.currency);
      validate(path.amount, () => this.amountProblem());
      required(path.date, { message: TEXT.chooseTheDate });
      validate(path.date, ({ value }) =>
        value() > this.today ? { kind: 'future', message: TEXT.thatDayHasntComeYet } : undefined,
      );
      validate(path.toAccountId, ({ value, valueOf }) =>
        this.moves() && value() === valueOf(path.fromAccountId)
          ? { kind: 'same', message: TEXT.chooseAnAccountOtherThan }
          : undefined,
      );
      validate(path.exchangeRate, ({ value }) =>
        this.moves() && this.change.asked() && parseRate(value()) === null
          ? { kind: 'rate', message: TEXT.enterTheExchangeRateLike }
          : undefined,
      );
      maxLength(path.note, 500, { message: TEXT.useUpTo500Characters });
    },
    fieldOfCode: {
      AMOUNT_MUST_BE_POSITIVE: 'amount',
      EXCHANGE_RATE_REQUIRED: 'exchangeRate',
      TRANSFER_SAME_ACCOUNT: 'toAccountId',
    },
    send: () => this.save(),
  });
  protected readonly moves = computed(() => this.form.model().moves);
  /** La cuenta que no es la de la meta: puede tener otra moneda. */
  private readonly other = computed(() => {
    const { fromAccountId, toAccountId } = this.form.model();
    return this.withdraw ? toAccountId : fromAccountId;
  });
  private readonly otherCurrency = computed(
    () =>
      this.data.catalog.accounts.find(({ id }) => id === this.other())?.currency ??
      this.goal.currency,
  );
  private readonly base = this.workspace?.baseCurrency ?? '';
  protected readonly change = exchanging(
    this.form.model,
    this.data.catalog.rates,
    this.base,
    () => ({ amount: this.goal.currency, account: this.otherCurrency() }),
  );
  private readonly amount = computed(() => parseAmount(this.form.model().amount));
  protected readonly converted = computed(() => {
    const amount = this.change.inAccount(this.amount());
    return this.change.converts() && amount
      ? `${this.withdraw ? TEXT.youllReceive : TEXT.youllTakeOut} ${formatMoney(amount, this.otherCurrency())}.`
      : null;
  });
  protected readonly meaning = computed(() => {
    if (this.moves()) {
      return this.withdraw ? TEXT.theMoneyGoesBackTo : TEXT.theMoneyGoesToYour;
    }
    const reason = this.canMove || this.original ? '' : TEXT.toMoveMoneyYouNeed(this.goal.currency);
    return TEXT.itDoesntChangeYourAccount(reason);
  });
  protected readonly outcome = computed(() => {
    const amount = this.amount();
    if (!amount) {
      return '';
    }
    const { saved, percent, remaining, reached } = after(this.goal, this.signed(amount));
    if (saved < 0) {
      return '';
    }
    const of =
      percent === undefined ? '' : TEXT.ofTarget(this.money(this.goal.targetAmount ?? 0), percent);
    const left = reached
      ? TEXT.withThisYouReachYour
      : remaining
        ? TEXT.toGo(this.money(remaining))
        : '';
    return TEXT.youllHave(this.money(saved), of, this.withdraw ? '' : left);
  });

  /** Lo que cambia en la meta. Al corregir un apunte, solo la diferencia. */
  private signed(amount: number): number {
    return (this.withdraw ? -amount : amount) - (this.original?.amount ?? 0);
  }

  private savingsOfGoal() {
    const { accounts } = this.data.catalog;
    const all = savingsAccounts(accounts, this.goal.currency);
    const linked = all.filter(({ id }) => id === this.goal.linkedAccountId);
    return linked.length > 0 ? linked : all;
  }

  private otherAccounts() {
    const { currency, linkedAccountId } = this.goal;
    return this.data.catalog.accounts
      .filter(({ archived, type }) => !archived && type !== 'CREDIT_CARD')
      .filter(({ id }) => id !== linkedAccountId)
      .sort((a, b) => Number(b.currency === currency) - Number(a.currency === currency));
  }

  private firstAccounts() {
    const savings = this.savings.at(0)?.id ?? '';
    const other = this.others.find(({ id }) => id !== savings)?.id ?? '';
    return this.withdraw
      ? { fromAccountId: savings, toAccountId: other }
      : { fromAccountId: other, toAccountId: savings };
  }

  private amountProblem(): { kind: string; message: string } | undefined {
    const amount = this.amount();
    if (!amount) {
      return undefined;
    }
    // Lo que el servidor puede quitar o poner de una vez
    const kept = this.withdraw ? this.goal.saved - amount : this.goal.saved + this.signed(amount);
    if (Math.round(kept * 100) < 0) {
      return {
        kind: 'saved',
        message: this.original
          ? TEXT.withThatAmountTheGoal
          : TEXT.thisGoalHasYouCant(this.money(this.goal.saved)),
      };
    }
    if (!this.moves()) {
      return undefined;
    }
    const { fromAccountId } = this.form.model();
    const { catalog } = this.data;
    const leaving = this.withdraw ? amount : this.change.inAccount(amount);
    const available =
      leaving === null
        ? undefined
        : shortOf(
            {
              type: 'TRANSFER',
              accountId: fromAccountId,
              amount: leaving.toFixed(2),
              pending: false,
            },
            catalog,
            catalog.balances,
          );
    return available === undefined
      ? undefined
      : {
          kind: 'short',
          message: shortMessage(
            catalog.names.get(fromAccountId) ?? '',
            available,
            this.withdraw ? this.goal.currency : this.otherCurrency(),
          ),
        };
  }

  protected move(moves: boolean): void {
    this.form.model.update((value) => ({ ...value, moves }));
  }

  private async save(): Promise<void> {
    const { goal, original } = this;
    const goalId = goal.id;
    const { date, note, fromAccountId, toAccountId, exchangeRate } = this.form.model();
    const amount = this.amount() ?? 0;
    const body: ContributionInput = {
      amount: this.withdraw ? -amount : amount,
      date,
      note: note.trim() || undefined,
    };
    if (this.moves()) {
      Object.assign(body, {
        fromAccountId,
        toAccountId,
        exchangeRate: this.change.converts() ? (this.change.rate() ?? undefined) : undefined,
      });
    }
    await this.transactions.creating(
      firstValueFrom(
        this.api.invoke(addContribution, {
          goalId,
          'Idempotency-Key': this.attempt.keyFor(body),
          body,
        }),
      ),
    );
    // Se retira para usarlo: que baje de su monto no quita que se logró. Después del retiro: si este falla, nada cambió
    if (this.withdraw && !original && statusOf(goal) === 'ACHIEVED' && goal.status !== 'ACHIEVED') {
      const achieved = toInput(goal, { status: 'ACHIEVED' });
      await firstValueFrom(this.api.invoke(updateGoal, { goalId, body: achieved }));
    }
    if (original) {
      // Un apunte no se edita: se pone el nuevo y se quita el anterior. Si falla aquí, al repetir no se duplica
      await firstValueFrom(
        this.api.invoke(deleteContribution, { goalId, contributionId: original.id }),
      );
    }
    const [exchange, typed] = [this.change.asked(), parseRate(exchangeRate)];
    if (this.moves() && exchange?.to === this.base && typed) {
      const known = { fromCurrency: exchange.from, toCurrency: exchange.to, date, rate: typed };
      await rememberRate(this.api, this.data.catalog.rates, known, this.today);
    }
    const { reached } = after(goal, this.signed(amount));
    this.toaster.show(
      original
        ? TEXT.changesSaved
        : this.withdraw
          ? TEXT.withdrawalSaved
          : reached && statusOf(goal) !== 'ACHIEVED'
            ? TEXT.goalAchieved
            : TEXT.contributionSaved,
    );
    this.transactions.notify();
    this.dialog.close(true);
  }

  protected cancel(): void {
    if (!this.form.busy()) {
      this.dialog.close();
    }
  }
}
