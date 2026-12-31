import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import {
  Component,
  OnInit,
  computed,
  effect,
  inject,
  input,
  output,
  resource,
  signal,
} from '@angular/core';
import { FormField, FormRoot, required, validate } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { AccountRow } from '../../core/accounts/overview';
import { optionalAmount } from '../../core/forms/amount-rules';
import { apiForm } from '../../core/forms/api-form';
import { ApiError } from '../../core/http/api-error';
import { Due, outsideInstallments } from '../../core/installments/due';
import { PaidInstallments } from '../../core/installments/paid-installments';
import { categoryNamed } from '../../core/transactions/categories';
import { Catalog, loadCatalog } from '../../core/transactions/catalog';
import { SaveAttempt, shortMessage, shortOf, suggestedRate } from '../../core/transactions/entry';
import { Transactions } from '../../core/transactions/transactions';
import { ActiveWorkspace } from '../../core/workspace/active-workspace';
import { Today } from '../../core/workspace/today';
import { Api } from '../../shared/api/api';
import {
  createTransaction,
  listCardMonths,
  listPlans,
  markInstallment,
  payCard,
} from '../../shared/api/functions';
import {
  CardMonth,
  CardPayment,
  CardPaymentInput,
  InstallmentPlan,
  TransactionInput,
} from '../../shared/api/models';
import { amountText, parseAmount } from '../../shared/format/amounts';
import { currencyWord } from '../../shared/format/currency-word';
import { formatDate, inSentence } from '../../shared/format/dates';
import { MoneyPipe } from '../../shared/format/money';
import { DialogFrame } from '../../shared/ui/dialog-frame';
import { ErrorMessage } from '../../shared/ui/error-message';
import { Control, Field } from '../../shared/ui/field';
import { LoadState } from '../../shared/ui/load-state';
import { SubmitButton } from '../../shared/ui/submit-button';
import { Toaster } from '../../shared/ui/toast';
import { overDebt, owedStatement, proposal } from './pay-card';
import { Value, texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    pay: (name: Value) => `Pagar ${name}`,
    from: '¿De qué cuenta sale?',
    date: 'Fecha',
    whatYouPayIn: (word: Value) => `Pagas de la deuda en ${word}`,
    whatItCostsIn: (word: Value) => `Lo que te cuesta, en ${word}`,
    total: 'Total que sale de tu cuenta',
    fromTheBank: (month: Value) => `Es lo que cobra el banco por ${month}.`,
    itsApproximate: 'Es un aproximado: cámbialo por lo que cobre el banco.',
    theExtraIsInterest: (amount: Value) =>
      `Los ${amount} de más son intereses o comisiones: anotarlos en ese mes`,
    interest: 'Intereses y comisiones',
    payFromAnAccountIn: (word: Value) =>
      `Para pagar con esta pantalla hace falta una cuenta en ${word}. También puedes pasar dinero a la tarjeta con «Mover dinero».`,
    cancel: 'Cancelar',
    save: 'Pagar',
    chooseAnAccount: 'Elige una cuenta.',
    chooseTheDate: 'Elige la fecha.',
    enterHowMuch: 'Escribe cuánto pagas.',
    enterWhatItCosts: 'Escribe cuánto te cuesta.',
    enterHowMuchOfThatDebt: 'Escribe cuánto pagas de esa deuda.',
    paid: 'Pago guardado.',
    someInstallmentsWerent:
      'El pago se guardó, pero alguna cuota no quedó marcada como pagada. Márcala en Cuotas.',
  },
  en: {
    pay: (name: Value) => `Pay ${name}`,
    from: 'Which account are you paying from?',
    date: 'Date',
    whatYouPayIn: (word: Value) => `Paying toward what you owe in ${word}`,
    whatItCostsIn: (word: Value) => `What it costs you, in ${word}`,
    total: 'Total leaving your account',
    fromTheBank: (month: Value) => `This is what your bank charges for ${month}.`,
    itsApproximate: 'This is an estimate. Change it to what your bank charges.',
    theExtraIsInterest: (amount: Value) =>
      `The extra ${amount} is interest or fees: record it in that month`,
    interest: 'Interest and fees',
    payFromAnAccountIn: (word: Value) =>
      `To pay from here, you need an account in ${word}. You can also send money to the card with “Move money”.`,
    cancel: 'Cancel',
    save: 'Pay',
    chooseAnAccount: 'Choose an account.',
    chooseTheDate: 'Choose a date.',
    enterHowMuch: 'Enter how much you’re paying.',
    enterWhatItCosts: 'Enter what it costs you.',
    enterHowMuchOfThatDebt: 'Enter how much of that debt you’re paying.',
    paid: 'Payment saved.',
    someInstallmentsWerent:
      'The payment was saved, but some installments weren’t marked as paid. Mark them in Installments.',
  },
});

/** Con su segunda moneda. */
export type TwoCurrencyCard = AccountRow & Required<Pick<AccountRow, 'extra'>>;

export interface PayCardData {
  card: TwoCurrencyCard;
  name: string;
}

interface Loaded {
  catalog: Catalog;
  months: readonly CardMonth[];
  plans: readonly InstallmentPlan[];
}

const positive = (text: string): number | undefined => {
  const amount = parseAmount(text) ?? 0;
  return amount > 0 ? amount : undefined;
};

/** Pagar una tarjeta con deuda en dos monedas. */
@Component({
  selector: 'app-pay-card-form',
  imports: [
    Control,
    ErrorMessage,
    Field,
    FormField,
    FormRoot,
    MoneyPipe,
    PaidInstallments,
    SubmitButton,
  ],
  template: `
    @if (accounts().length === 0) {
      <p class="notice">{{ t.payFromAnAccountIn(word(card().currency)) }}</p>
    } @else {
      <form class="form" [formRoot]="form.fields">
        <div class="pair">
          <app-field [label]="t.whatYouPayIn(word(card().currency))">
            <input
              appControl
              inputmode="decimal"
              autocomplete="off"
              placeholder="0.00"
              [formField]="form.fields.amount"
            />
          </app-field>
          <app-field [label]="t.whatYouPayIn(word(extra().currency))">
            <input
              appControl
              inputmode="decimal"
              autocomplete="off"
              placeholder="0.00"
              [formField]="form.fields.extraAmount"
            />
          </app-field>
          <app-field class="wide" [label]="t.whatItCostsIn(word(card().currency))">
            <input
              appControl
              inputmode="decimal"
              autocomplete="off"
              placeholder="0.00"
              [formField]="form.fields.extraCost"
            />
          </app-field>
        </div>
        <p class="notice">
          {{ t.total }}: <strong>{{ total() | money: card().currency }}</strong>
          <span class="hint">{{ source() }}</span>
        </p>
        @if (over() > 0) {
          <label class="check">
            <input type="checkbox" [formField]="form.fields.interest" />
            <span>{{ t.theExtraIsInterest(over() | money: card().currency) }}</span>
          </label>
        }
        <div class="pair">
          <app-field [label]="t.from">
            <select appControl [formField]="form.fields.accountId">
              @for (account of accounts(); track account.id) {
                <option [value]="account.id">{{ loaded().catalog.names.get(account.id) }}</option>
              }
            </select>
          </app-field>
          <app-field [label]="t.date">
            <input appControl type="date" [formField]="form.fields.date" />
          </app-field>
        </div>
        @for (debt of plans(); track debt.currency) {
          <app-paid-installments
            [plans]="debt.plans"
            [date]="form.model().date"
            [today]="today()"
            [outside]="debt.outside"
            [currency]="debt.currency"
            (chosen)="covered.set(debt.currency, $event)"
          />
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
          <app-submit-button [label]="t.save" [busy]="form.busy()" [wait]="form.wait()" />
        </div>
      </form>
    }
  `,
  styles: `
    .wide {
      grid-column: 1 / -1;
    }
    .notice {
      margin: 0;
    }
    .notice .hint {
      display: block;
    }
  `,
})
export class PayCardForm implements OnInit {
  protected readonly t = TEXT;
  private readonly api = inject(Api);
  private readonly toaster = inject(Toaster);
  private readonly transactions = inject(Transactions);
  protected readonly today = inject(Today).date;
  readonly card = input.required<TwoCurrencyCard>();
  readonly loaded = input.required<Loaded>();
  readonly working = output<boolean>();
  readonly done = output();
  protected readonly word = currencyWord;

  protected readonly extra = computed(() => this.card().extra);
  /** Dinero propio en la moneda de la tarjeta: con otra no se sabría cuánto costó cada parte. */
  protected readonly accounts = computed(() =>
    this.loaded().catalog.accounts.filter(
      ({ archived, type, currency }) =>
        !archived && type !== 'CREDIT_CARD' && currency === this.card().currency,
    ),
  );
  private readonly statement = computed(() => owedStatement(this.loaded().months, this.today()));
  private readonly attempt = new SaveAttempt();
  /** Las cuotas elegidas, por la moneda de su tarjeta. */
  protected readonly covered = new Map<string, readonly Due[]>();

  protected readonly form = apiForm({
    initial: {
      ...{ amount: '', extraAmount: '', extraCost: '', interest: true },
      ...{ accountId: '', date: '' },
    },
    rules: (path) => {
      optionalAmount(path.amount, () => this.card().currency);
      optionalAmount(path.extraAmount, () => this.extra().currency);
      optionalAmount(path.extraCost, () => this.card().currency);
      validate(path.amount, ({ value, valueOf }) =>
        !parseAmount(value()) && !parseAmount(valueOf(path.extraAmount))
          ? { kind: 'required', message: TEXT.enterHowMuch }
          : undefined,
      );
      validate(path.extraCost, ({ value, valueOf }) =>
        parseAmount(valueOf(path.extraAmount)) && !parseAmount(value())
          ? { kind: 'required', message: TEXT.enterWhatItCosts }
          : undefined,
      );
      validate(path.extraAmount, ({ value, valueOf }) =>
        parseAmount(valueOf(path.extraCost)) && !parseAmount(value())
          ? { kind: 'required', message: TEXT.enterHowMuchOfThatDebt }
          : undefined,
      );
      required(path.accountId, { message: TEXT.chooseAnAccount });
      required(path.date, { message: TEXT.chooseTheDate });
      validate(path.accountId, ({ value }) => this.short(value()));
    },
    fieldOfCode: {},
    send: () => this.save(),
  });
  protected readonly total = computed(() => {
    const { amount, extraCost } = this.form.model();
    return Math.round(((parseAmount(amount) ?? 0) + (parseAmount(extraCost) ?? 0)) * 100) / 100;
  });
  protected readonly over = computed(() =>
    overDebt(parseAmount(this.form.model().amount) ?? 0, this.card().debt),
  );
  protected readonly source = computed(() => {
    const statement = this.statement();
    return statement?.totalAmount === this.total()
      ? TEXT.fromTheBank(inSentence(formatDate(statement.period, 'month')))
      : TEXT.itsApproximate;
  });
  protected readonly plans = computed(() =>
    [this.card(), this.extra()].flatMap(({ id, balance, currency }) => {
      const plans = this.loaded().plans.filter(
        (plan) => plan.cardAccountId === id && plan.status === 'ACTIVE',
      );
      return plans.length > 0
        ? [{ currency, plans, outside: outsideInstallments(balance, plans) }]
        : [];
    }),
  );

  constructor() {
    effect(() => this.working.emit(this.form.busy()));
  }

  ngOnInit(): void {
    const [card, extra] = [this.card(), this.extra()];
    const rate = suggestedRate(
      this.loaded().catalog.rates,
      extra.currency,
      card.currency,
      this.today(),
    );
    const proposed = proposal({ debt: card.debt, extraDebt: extra.debt }, rate, this.statement());
    const total = proposed.amount + (proposed.extraCost ?? 0);
    const { balances } = this.loaded().catalog;
    // La primera donde alcanza
    const from =
      this.accounts().find(({ id }) => (balances.get(id) ?? 0) >= total) ?? this.accounts().at(0);
    this.form.model.update((value) => ({
      ...value,
      amount: amountText(proposed.amount || undefined, card.currency),
      extraAmount: amountText(proposed.extraAmount || undefined, extra.currency),
      extraCost: amountText(proposed.extraCost, card.currency),
      accountId: from?.id ?? '',
      date: this.today(),
    }));
  }

  private short(accountId: string) {
    const { accounts, balances, names } = this.loaded().catalog;
    const { currency } = this.card();
    const available = shortOf(
      { type: 'TRANSFER', amount: amountText(this.total(), currency), accountId, pending: false },
      { accounts },
      balances,
    );
    return available === undefined
      ? undefined
      : {
          kind: 'short',
          message: shortMessage(names.get(accountId) ?? '', available, currency),
        };
  }

  protected cancel(): void {
    if (!this.form.busy()) {
      this.done.emit();
    }
  }

  private async save(): Promise<void> {
    const paid = await this.send();
    const marked = await this.markCovered(paid);
    this.toaster.show(marked ? TEXT.paid : TEXT.someInstallmentsWerent);
    this.transactions.notify();
    this.done.emit();
  }

  private async send(): Promise<Partial<CardPayment>> {
    const { accountId, date, interest, ...typed } = this.form.model();
    const amount = parseAmount(typed.amount);
    const extraAmount = positive(typed.extraAmount);
    const extraCost = positive(typed.extraCost);
    if (!amount) {
      // Solo la segunda deuda: es una transferencia normal a ella
      const body: TransactionInput = {
        ...{ type: 'TRANSFER', date, amount: extraCost ?? 0, accountId },
        ...{ toAccountId: this.extra().id, toAmount: extraAmount },
      };
      const key = this.attempt.keyFor(body);
      const sent = this.api.invoke(createTransaction, { 'Idempotency-Key': key, body });
      return { extraPayment: await this.transactions.creating(firstValueFrom(sent)) };
    }
    const over = interest ? this.over() : 0;
    const body: CardPaymentInput = {
      ...{ fromAccountId: accountId, date, amount, extraAmount, extraCost },
      ...(over > 0
        ? {
            interest: over,
            interestCategoryId: (
              await categoryNamed(
                this.api,
                this.loaded().catalog.categories,
                'EXPENSE',
                TEXT.interest,
              )
            ).id,
            interestNote: TEXT.interest,
          }
        : {}),
    };
    const key = this.attempt.keyFor(body);
    const sent = this.api.invoke(payCard, {
      ...{ accountId: this.card().id, 'Idempotency-Key': key, body },
    });
    return this.transactions.creating(firstValueFrom(sent));
  }

  /** El pago ya está guardado: si alguna no se pudo marcar, se dice y no se repite el pago. */
  private async markCovered({ payment, extraPayment }: Partial<CardPayment>): Promise<boolean> {
    let marked = true;
    for (const [paid, { currency }] of [
      [payment, this.card()],
      [extraPayment, this.extra()],
    ] as const) {
      for (const { plan, installment } of paid ? (this.covered.get(currency) ?? []) : []) {
        const body = { paid: true, paymentTransactionId: paid?.id };
        const params = { planId: plan.id, number: installment.number, body };
        try {
          await firstValueFrom(this.api.invoke(markInstallment, params));
        } catch (error) {
          if (!(error instanceof ApiError)) throw error;
          marked &&= error.code === 'INSTALLMENT_ALREADY_PAID';
        }
      }
    }
    return marked;
  }
}

/** El cuadro: trae lo que hace falta y enseña el formulario. */
@Component({
  selector: 'app-pay-card-dialog',
  imports: [DialogFrame, LoadState, PayCardForm],
  template: `
    <app-dialog-frame [heading]="t.pay(data.name)" [busy]="busy()">
      <app-load-state [of]="loaded" />
      @if (loaded.hasValue()) {
        <app-pay-card-form
          [card]="data.card"
          [loaded]="loaded.value()"
          (working)="busy.set($event)"
          (done)="dialog.close()"
        />
      }
    </app-dialog-frame>
  `,
})
export class PayCardDialog {
  protected readonly t = TEXT;
  private readonly api = inject(Api);
  private readonly active = inject(ActiveWorkspace);
  protected readonly dialog = inject<DialogRef>(DialogRef);
  protected readonly data = inject<PayCardData>(DIALOG_DATA);
  protected readonly busy = signal(false);

  protected readonly loaded = resource({
    loader: async (): Promise<Loaded> => {
      const [catalog, months, plans] = await Promise.all([
        loadCatalog(this.api, this.active),
        firstValueFrom(this.api.invoke(listCardMonths, { accountId: this.data.card.id })),
        this.active.hasModule('INSTALLMENTS') ? firstValueFrom(this.api.invoke(listPlans)) : [],
      ]);
      return { catalog, months, plans };
    },
  });
}
