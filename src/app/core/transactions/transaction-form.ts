import { Dialog } from '@angular/cdk/dialog';
import {
  Component,
  ElementRef,
  OnInit,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  resource,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { FormField, FormRoot, maxLength, required, validate } from '@angular/forms/signals';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Api } from '../../shared/api/api';
import {
  createTransaction,
  enableExtraCurrency,
  listPlans,
  listTransactions,
  markInstallment,
  getTransaction,
  updateTransaction,
} from '../../shared/api/functions';
import {
  Account,
  Category,
  CategoryKind,
  Transaction,
  TransactionInput,
  TxType,
} from '../../shared/api/models';
import { amountText, parseAmount, parseRate, rateText } from '../../shared/format/amounts';
import { currencyWord, otherCurrency } from '../../shared/format/currency-word';
import { formatDate, todayIn } from '../../shared/format/dates';
import { MoneyPipe, formatMoney } from '../../shared/format/money';
import { ErrorMessage } from '../../shared/ui/error-message';
import { Control, Field } from '../../shared/ui/field';
import { SubmitButton } from '../../shared/ui/submit-button';
import { Toaster } from '../../shared/ui/toast';
import { amountProblem, positiveAmount } from '../forms/amount-rules';
import { apiForm } from '../forms/api-form';
import { ApiError, mayHaveArrived } from '../http/api-error';
import { Due, outsideInstallments } from '../installments/due';
import { PaidInstallments } from '../installments/paid-installments';
import { ActiveWorkspace } from '../workspace/active-workspace';
import { cardRole, countsOnPayment, staysOnCard } from './cards';
import { Catalog } from './catalog';
import {
  Entry,
  EntryContext,
  SaveAttempt,
  currencies,
  effectiveRate,
  looksSame,
  shortMessage,
  shortOf,
  toldBy,
  suggestedRate,
  toInput,
} from './entry';
import { NEW_CATEGORY, categoryChoices, categoryNamed } from './categories';
import { rememberRate } from './remember-rate';
import { TransactionStart, Transactions } from './transactions';
import { Value, texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    expense: 'Egreso',
    moneyGoingOut: 'Dinero que sale:',
    aPurchaseABillOr: 'una compra, un recibo o un pago a alguien.',
    income: 'Ingreso',
    moneyComingIn: 'Dinero que entra:',
    yourSalaryASaleOr: 'tu sueldo, una venta o alguien que te paga.',
    transfer: 'Transferir',
    movesMoneyBetweenYourAccounts: 'Mueve dinero entre tus cuentas:',
    itDoesntCountAsAn:
      'no cuenta como gasto ni como ingreso. Si pagas a alguien, usa Egreso; si te pagan, Ingreso.',
    type: 'Tipo',
    purchaseCurrency: 'Moneda de la compra',
    amountGoingOut: 'Monto que sale',
    amount: 'Monto',
    from: 'Desde',
    account: 'Cuenta',
    youDontHaveAnotherAccount: 'No tienes otra cuenta',
    to: 'Hacia',
    chooseAnAccount: 'Elige una cuenta',
    incomingAmount: 'Monto que entra',
    exchangeRate: 'Tipo de cambio: ',
    per1: ' por 1 ',
    equals: (amount: Value) => `Equivale a ${amount}`,
    itsApproximateTheBankWill: 'Es aproximado: el banco usará el suyo al cobrarte.',
    exchangeRatePer1: (impliedRate: Value, base: Value, from: Value) =>
      `Tipo de cambio: ${impliedRate} ${base} por 1 ${from}.`,
    youDontHaveAnyCategories: (part: Value) =>
      `Aún no tienes categorías de ${part}. Escribe aquí la primera, o crea varias en Ajustes.`,
    incomeKind: 'ingresos',
    expenseKind: 'egresos',
    goToCategoriesInSettings: 'Ir a Categorías en Ajustes',
    category: 'Categoría',
    create: '+ Crear',
    newCategoryName: 'Nombre de la nueva categoría',
    eGGym: 'Ej.: Gym',
    date: 'Fecha',
    chooseACategory: 'Elige una categoría',
    createCategory: '+ Crear categoría…',
    noteOptional: 'Nota (opcional)',
    eGAtmWithdrawal: 'Ej.: Retiro de cajero',
    eGGroceries: 'Ej.: Mercado',
    projectOptional: 'Proyecto (opcional)',
    none: 'Ninguno',
    itsSavedForLaterIt:
      'Se guarda para después: no cambia tus saldos hasta que lo marques como pagado.',
    pendingNotPaidYet: 'Pendiente (aún no pagado)',
    deleteIt: 'Eliminar',
    cancel: 'Cancelar',
    saveAnyway: 'Guardar de todos modos',
    seeTheLatest: 'Ver cómo quedó',
    saveChanges: 'Guardar cambios',
    save: 'Guardar',
    firstCreateTheAccountThe: 'Crea primero la cuenta de la que sale el dinero.',
    chooseTheDate: 'Elige la fecha.',
    useUpTo500Characters: 'Usa hasta 500 caracteres.',
    thatDayHasntComeYet: 'Ese día aún no llega. Marca «Pendiente» para anotarlo desde ahora.',
    categoryRequired: 'Elige una categoría.',
    enterTheCategoryName: 'Escribe el nombre de la categoría.',
    useUpTo80Characters: 'Usa hasta 80 caracteres.',
    chooseWhichAccountItGoes: 'Elige a qué cuenta va.',
    chooseAnAccountOtherThan: 'Elige una cuenta distinta de la de origen.',
    enterTheExchangeRateLike: 'Escribe el tipo de cambio, como 3.74.',
    theCard: 'la tarjeta',
    cardPurchase: 'Compra con tarjeta:',
    increasesWhatYouOweOn: (account: Value) =>
      `sube lo que debes en ${account}. No es un egreso todavía: lo será cuando pagues la tarjeta.`,
    purchaseIncreasesDebt: (account: Value) =>
      `sube lo que debes en ${account}. Cuenta en tus egresos el día de la compra.`,
    cardPayment: 'Pago de tarjeta:',
    itsAnExpenseItLowers: (account: Value) => `es un egreso. Baja lo que debes en ${account}.`,
    lowersWhatYouOweOn: (account: Value) =>
      `baja lo que debes en ${account}. No suma otra vez: ya contaste cada compra.`,
    of: (part: Value, amount: Value) => `${part} de ${amount}`,
    withNote: (note: Value) => `: «${note}»`,
    youAlreadyRecordedOnIn: (what: Value, date: Value, detail: Value) =>
      `Ya anotaste ${what} el ${date} en esa cuenta${detail}. Si es otro, guárdalo de todos modos.`,
    aTransfer: 'una transferencia',
    anExpense: 'un egreso',
    anIncome: 'un ingreso',
    thePaymentWasSavedBut: 'El pago se guardó, pero no todas las cuotas. Márcalas en Cuotas.',
    changesSaved: 'Cambios guardados.',
    purchaseSavedYouCanSee: 'Compra guardada. La ves en Cuentas, dentro de la tarjeta.',
    transactionSaved: 'Movimiento guardado.',
  },
  en: {
    expense: 'Expense',
    moneyGoingOut: 'Money going out:',
    aPurchaseABillOr: 'a purchase, a bill or a payment to someone.',
    income: 'Income',
    moneyComingIn: 'Money coming in:',
    yourSalaryASaleOr: 'your paycheck, a sale or a payment from someone.',
    transfer: 'Transfer',
    movesMoneyBetweenYourAccounts: 'Moves money between your accounts:',
    itDoesntCountAsAn:
      'it doesn’t count as an expense or income. If you’re paying someone, use Expense; if someone’s paying you, use Income.',
    type: 'Type',
    purchaseCurrency: 'Purchase currency',
    amountGoingOut: 'Amount sent',
    amount: 'Amount',
    from: 'From',
    account: 'Account',
    youDontHaveAnotherAccount: 'You don’t have another account',
    to: 'To',
    chooseAnAccount: 'Choose an account',
    incomingAmount: 'Amount received',
    exchangeRate: 'Exchange rate: ',
    per1: ' per 1 ',
    equals: (amount: Value) => `That’s ${amount}`,
    itsApproximateTheBankWill: 'This is an estimate: your bank will use its own rate.',
    exchangeRatePer1: (impliedRate: Value, base: Value, from: Value) =>
      `Exchange rate: 1 ${from} = ${impliedRate} ${base}.`,
    youDontHaveAnyCategories: (part: Value) =>
      `You don’t have any ${part} categories yet. Type one here, or add several in Settings.`,
    incomeKind: 'income',
    expenseKind: 'expense',
    goToCategoriesInSettings: 'Go to Categories in Settings',
    category: 'Category',
    create: '+ Create',
    newCategoryName: 'New category name',
    eGGym: 'e.g., Gym',
    date: 'Date',
    chooseACategory: 'Choose a category',
    createCategory: '+ Create category…',
    noteOptional: 'Note (optional)',
    eGAtmWithdrawal: 'e.g., ATM withdrawal',
    eGGroceries: 'e.g., Groceries',
    projectOptional: 'Project (optional)',
    none: 'None',
    itsSavedForLaterIt:
      'It’s saved for later and won’t change your balances until you mark it as paid.',
    pendingNotPaidYet: 'Pending (not paid yet)',
    deleteIt: 'Delete',
    cancel: 'Cancel',
    saveAnyway: 'Save anyway',
    seeTheLatest: 'See the latest version',
    saveChanges: 'Save changes',
    save: 'Save',
    firstCreateTheAccountThe: 'First, create the account the money comes from.',
    chooseTheDate: 'Choose a date.',
    useUpTo500Characters: 'Use up to 500 characters.',
    thatDayHasntComeYet: 'That date is in the future. Check “Pending” to add it now.',
    categoryRequired: 'Choose a category.',
    enterTheCategoryName: 'Enter a category name.',
    useUpTo80Characters: 'Use up to 80 characters.',
    chooseWhichAccountItGoes: 'Choose the account it goes to.',
    chooseAnAccountOtherThan: 'Choose a different account.',
    enterTheExchangeRateLike: 'Enter an exchange rate, like 3.74.',
    theCard: 'the card',
    cardPurchase: 'Card purchase:',
    increasesWhatYouOweOn: (account: Value) =>
      `adds to what you owe on ${account}. It’s not an expense yet: it will be when you pay the card.`,
    purchaseIncreasesDebt: (account: Value) =>
      `adds to what you owe on ${account}. It counts as an expense on the day you buy.`,
    cardPayment: 'Card payment:',
    itsAnExpenseItLowers: (account: Value) =>
      `it counts as an expense and lowers what you owe on ${account}.`,
    lowersWhatYouOweOn: (account: Value) =>
      `lowers what you owe on ${account}. It isn’t counted again, since each purchase already was.`,
    of: (part: Value, amount: Value) => `${part} of ${amount}`,
    withNote: (note: Value) => `: “${note}”`,
    youAlreadyRecordedOnIn: (what: Value, date: Value, detail: Value) =>
      `You already added ${what} on ${date} in that account${detail}. If this is a different one, save it anyway.`,
    aTransfer: 'a transfer',
    anExpense: 'an expense',
    anIncome: 'income',
    thePaymentWasSavedBut:
      'The payment was saved, but some installments weren’t marked as paid. Mark them in Installments.',
    changesSaved: 'Changes saved.',
    purchaseSavedYouCanSee: 'Purchase saved. You’ll find it in Accounts, under the card.',
    transactionSaved: 'Transaction saved.',
  },
});

/** Para qué es cada tipo: sale debajo al elegirlo, y también al pasar el puntero. */
const TYPES: readonly { value: TxType; label: string; lead: string; help: string }[] = [
  {
    value: 'EXPENSE',
    label: TEXT.expense,
    lead: TEXT.moneyGoingOut,
    help: TEXT.aPurchaseABillOr,
  },
  {
    value: 'INCOME',
    label: TEXT.income,
    lead: TEXT.moneyComingIn,
    help: TEXT.yourSalaryASaleOr,
  },
  {
    value: 'TRANSFER',
    label: TEXT.transfer,
    lead: TEXT.movesMoneyBetweenYourAccounts,
    help: TEXT.itDoesntCountAsAn,
  },
];

/** Delante del id de una tarjeta: su otra moneda, que aún no existe en el servidor. */
const NEW_CURRENCY = 'new:';
const isNew = (accountId: string) => accountId.startsWith(NEW_CURRENCY);

/** Registrar o editar un egreso, un ingreso o una transferencia. */
@Component({
  selector: 'app-transaction-form',
  imports: [
    Control,
    ErrorMessage,
    Field,
    FormField,
    FormRoot,
    MoneyPipe,
    PaidInstallments,
    RouterLink,
    SubmitButton,
  ],
  template: `
    <form class="form" [formRoot]="form.fields">
      @if (!start().heading && !start().card) {
        <fieldset class="segmented" [class.expense]="form.model().type === 'EXPENSE'">
          <legend>{{ t.type }}</legend>
          @for (type of types; track type.value) {
            <label>
              <input
                type="radio"
                [value]="type.value"
                [title]="type.lead + ' ' + type.help"
                [formField]="form.fields.type"
              />
              <span>{{ type.label }}</span>
            </label>
          }
        </fieldset>
      }
      @if (!start().heading || start().explains) {
        <p class="notice flush">
          <strong>{{ explained().lead }}</strong> {{ explained().help }}
        </p>
      }
      @if (coins().length > 1) {
        <fieldset class="segmented">
          <legend>{{ t.purchaseCurrency }}</legend>
          @for (coin of coins(); track coin.currency) {
            <label>
              <input
                type="radio"
                name="purchase-currency"
                [value]="coin.currency"
                [checked]="coin.id === form.model().accountId"
                (change)="payIn(coin.id)"
              />
              <span>{{ coin.label }}</span>
            </label>
          }
        </fieldset>
      }
      <div class="pair">
        <app-field [label]="money().asksToAmount ? t.amountGoingOut : t.amount">
          <div class="amount">
            <input
              #amount
              appControl
              inputmode="decimal"
              autocomplete="off"
              placeholder="0.00"
              [class.expense]="spends()"
              [class.income]="form.model().type === 'INCOME'"
              [formField]="form.fields.amount"
            />
            <span>{{ money().from }}</span>
          </div>
        </app-field>
        <app-field [label]="transfer() ? t.from : t.account">
          <select appControl [formField]="form.fields.accountId">
            @if (!form.model().accountId) {
              <option value="">{{ t.youDontHaveAnotherAccount }}</option>
            }
            @for (account of origins(); track account.id) {
              <option [value]="account.id">{{ account.label }}</option>
            }
          </select>
        </app-field>
        @if (transfer()) {
          <app-field [label]="t.to">
            <select appControl [formField]="form.fields.toAccountId">
              <option value="">{{ t.chooseAnAccount }}</option>
              @for (account of accounts(); track account.id) {
                <option [value]="account.id">{{ catalog().names.get(account.id) }}</option>
              }
            </select>
          </app-field>
        }
        @if (money().asksToAmount) {
          <app-field [label]="t.incomingAmount">
            <div class="amount">
              <input
                appControl
                inputmode="decimal"
                autocomplete="off"
                placeholder="0.00"
                [formField]="form.fields.toAmount"
              />
              <span>{{ money().to }}</span>
            </div>
          </app-field>
        }
      </div>
      @if (money().asksRate) {
        <div class="notice rate">
          <app-field [label]="t.exchangeRate + base() + t.per1 + money().from">
            <input
              appControl
              inputmode="decimal"
              autocomplete="off"
              placeholder="0.00"
              [formField]="form.fields.exchangeRate"
            />
          </app-field>
          <p>
            @if (inBase(); as amount) {
              <strong>{{ t.equals(amount | money: base()) }}</strong>
            }
            @if (card()) {
              <span class="hint">{{ t.itsApproximateTheBankWill }}</span>
            }
          </p>
        </div>
      } @else if (money().implied && inBase()) {
        <p class="hint">
          {{ t.exchangeRatePer1(impliedRate(), base(), money().from ?? '') }}
        </p>
      }
      @if (cardPlans().length > 0) {
        <app-paid-installments
          [plans]="cardPlans()"
          [date]="form.model().date"
          [today]="today()"
          [outside]="outside()"
          [currency]="paidCard()?.currency ?? base()"
          (chosen)="covers($event)"
        />
      }
      @if (noCategories()) {
        <div class="notice flush">
          <p>
            {{
              t.youDontHaveAnyCategories(
                form.model().type === 'INCOME' ? t.incomeKind : t.expenseKind
              )
            }}
          </p>
          <a class="link" routerLink="/settings/categories">{{ t.goToCategoriesInSettings }}</a>
        </div>
      }
      @if (!transfer() && compact()) {
        @if (!noCategories()) {
          <fieldset
            class="chips"
            [attr.aria-describedby]="categoryError() ? 'category-error' : null"
          >
            <legend>{{ t.category }}</legend>
            @for (category of categories(); track category.id) {
              <label>
                <input type="radio" [value]="category.id" [formField]="form.fields.categoryId" />
                <span>{{ category.label }}</span>
              </label>
            }
            <label>
              <input type="radio" [value]="newCategory" [formField]="form.fields.categoryId" />
              <span>{{ t.create }}</span>
            </label>
            <p id="category-error" aria-live="polite">{{ categoryError() }}</p>
          </fieldset>
        }
        @if (creating()) {
          <app-field [label]="t.newCategoryName">
            <input
              appControl
              autocomplete="off"
              [placeholder]="t.eGGym"
              [formField]="form.fields.categoryName"
            />
          </app-field>
        }
      }
      <div class="pair">
        <app-field [label]="t.date">
          <input appControl type="date" [formField]="form.fields.date" />
        </app-field>
        @if (!transfer() && !compact()) {
          @if (!noCategories()) {
            <app-field [label]="t.category">
              <select appControl [formField]="form.fields.categoryId">
                <option value="">{{ t.chooseACategory }}</option>
                @for (category of categories(); track category.id) {
                  <option [value]="category.id">{{ category.label }}</option>
                }
                <option [value]="newCategory">{{ t.createCategory }}</option>
              </select>
            </app-field>
          }
          @if (creating()) {
            <app-field [label]="t.newCategoryName">
              <input
                appControl
                autocomplete="off"
                [placeholder]="t.eGGym"
                [formField]="form.fields.categoryName"
              />
            </app-field>
          }
        }
        <app-field [label]="t.noteOptional">
          <input
            appControl
            autocomplete="off"
            [placeholder]="transfer() ? t.eGAtmWithdrawal : t.eGGroceries"
            [formField]="form.fields.note"
          />
        </app-field>
        @if (asksProject()) {
          <app-field [label]="t.projectOptional">
            <select appControl [formField]="form.fields.projectId">
              <option value="">{{ t.none }}</option>
              @for (project of projects(); track project.id) {
                <option [value]="project.id">{{ project.name }}</option>
              }
            </select>
          </app-field>
        }
      </div>
      <label class="check">
        <input type="checkbox" [title]="t.itsSavedForLaterIt" [formField]="form.fields.pending" />
        {{ t.pendingNotPaidYet }}
      </label>
      <div role="alert">
        @if (repeated(); as known) {
          <p class="notice same">{{ describe(known) }}</p>
        }
      </div>
      <app-error-message [error]="form.error()">
        @if (changed()) {
          <button type="button" class="btn" (click)="loadLatest()">{{ t.seeTheLatest }}</button>
        }
      </app-error-message>
      <div class="actions">
        @if (start().original) {
          <button
            type="button"
            class="btn btn-danger first"
            [attr.aria-disabled]="busy() || null"
            (click)="remove()"
          >
            {{ t.deleteIt }}
          </button>
        }
        <button type="button" class="btn" [attr.aria-disabled]="busy() || null" (click)="cancel()">
          {{ t.cancel }}
        </button>
        <app-submit-button
          [label]="repeated() ? t.saveAnyway : start().original ? t.saveChanges : t.save"
          [busy]="busy()"
          [wait]="form.wait()"
        />
      </div>
    </form>
  `,
  styles: `
    .expense :checked + span {
      border-color: var(--color-expense);
      background: var(--color-expense);
    }
    .amount {
      position: relative;

      input {
        padding-inline-end: 3.25rem;
        font-size: var(--text-kpi);
        font-weight: 700;
      }
      span {
        position: absolute;
        inset-block: 0;
        inset-inline-end: 10px;
        display: grid;
        place-items: center;
        color: var(--color-text-muted);
        pointer-events: none;
      }
      .expense {
        color: var(--color-expense);
      }
      .income {
        color: var(--color-income);
      }
    }
    .notice {
      margin: 0;
      overflow-wrap: anywhere;
    }
    .flush {
      margin-block-end: 0;
    }
    .rate .hint {
      display: block;
    }
    .rate {
      display: flex;
      flex-wrap: wrap;
      align-items: end;
      gap: var(--space-2) var(--space-4);

      app-field {
        flex: 1 1 10rem;
      }
      p {
        flex: 1 1 8rem;
        align-content: center;
        min-block-size: var(--touch);
      }
    }
    .chips {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
      min-inline-size: 0;
      margin: 0;
      padding: 0;
      border: 0;

      legend {
        margin-block-end: var(--space-1);
        padding: 0;
        color: var(--color-text-muted);
        font-size: var(--text-sm);
      }
      label {
        position: relative;
        display: grid;
        min-block-size: var(--touch);
        min-inline-size: var(--touch);
        max-inline-size: 100%;
      }
      input {
        position: absolute;
        inset: 0;
        z-index: 1;
        inline-size: 100%;
        block-size: 100%;
        margin: 0;
        opacity: 0;
        cursor: pointer;
      }
      span {
        display: grid;
        place-items: center;
        padding-inline: var(--space-3);
        border: 1px solid var(--color-field-border);
        border-radius: calc(var(--touch) / 2);
        background: var(--color-surface);
        overflow-wrap: anywhere;
      }
      :checked + span {
        border-color: var(--color-primary);
        background: var(--color-primary-soft);
        color: var(--color-primary-strong);
        font-weight: 600;
      }
      :focus-visible + span {
        outline: 2px solid var(--color-primary);
        outline-offset: 2px;
      }
      p {
        flex-basis: 100%;
        color: var(--color-danger);
        font-size: var(--text-sm);
      }
      p:empty {
        display: none;
      }
    }
    .first {
      margin-inline-end: auto;
    }
  `,
})
export class TransactionForm implements OnInit {
  protected readonly t = TEXT;
  private readonly api = inject(Api);
  private readonly dialog = inject(Dialog);
  private readonly toaster = inject(Toaster);
  private readonly transactions = inject(Transactions);
  private readonly active = inject(ActiveWorkspace);
  readonly start = input.required<TransactionStart>();
  readonly catalog = input.required<Catalog>();
  readonly compact = input(false);
  readonly working = output<boolean>();
  readonly done = output();
  private readonly amountBox = viewChild.required<ElementRef<HTMLInputElement>>('amount');

  protected readonly types = TYPES;
  protected readonly newCategory = NEW_CATEGORY;
  protected readonly base = computed(() => this.active.workspace()?.baseCurrency ?? '');
  protected readonly today = () => todayIn(this.active.workspace()?.timezone ?? 'UTC');
  private readonly attempt = new SaveAttempt();
  /** Otra persona lo cambió mientras estaba abierto. */
  protected readonly changed = signal(false);
  private unsure = false;

  protected readonly form = apiForm<Entry>({
    initial: {
      type: 'EXPENSE',
      amount: '',
      accountId: '',
      toAccountId: '',
      toAmount: '',
      exchangeRate: '',
      date: '',
      categoryId: '',
      categoryName: '',
      note: '',
      projectId: '',
      pending: false,
    },
    rules: (path) => {
      positiveAmount(path.amount, () => this.money().from ?? this.base());
      validate(path.amount, () => {
        const available = shortOf(this.form.model(), this.context(), this.catalog().balances);
        return available === undefined
          ? undefined
          : { kind: 'short', message: this.short(available) };
      });
      required(path.accountId, { message: TEXT.firstCreateTheAccountThe });
      required(path.date, { message: TEXT.chooseTheDate });
      maxLength(path.note, 500, { message: TEXT.useUpTo500Characters });
      validate(path.date, ({ value, valueOf }) =>
        value() > this.today() && !valueOf(path.pending)
          ? {
              kind: 'future',
              message: TEXT.thatDayHasntComeYet,
            }
          : undefined,
      );
      validate(path.categoryId, ({ value, valueOf }) =>
        valueOf(path.type) !== 'TRANSFER' && !value()
          ? { kind: 'required', message: TEXT.categoryRequired }
          : undefined,
      );
      validate(path.categoryName, ({ value, valueOf }) =>
        valueOf(path.type) === 'TRANSFER' || valueOf(path.categoryId) !== NEW_CATEGORY
          ? undefined
          : !value().trim()
            ? { kind: 'required', message: TEXT.enterTheCategoryName }
            : value().trim().length > 80
              ? { kind: 'maxLength', message: TEXT.useUpTo80Characters }
              : undefined,
      );
      validate(path.toAccountId, ({ value, valueOf }) =>
        valueOf(path.type) !== 'TRANSFER'
          ? undefined
          : !value()
            ? { kind: 'required', message: TEXT.chooseWhichAccountItGoes }
            : value() === valueOf(path.accountId)
              ? { kind: 'same', message: TEXT.chooseAnAccountOtherThan }
              : undefined,
      );
      validate(path.toAmount, ({ value }) =>
        this.money().asksToAmount
          ? amountProblem(value(), this.money().to ?? this.base())
          : undefined,
      );
      validate(path.exchangeRate, ({ value }) =>
        this.money().asksRate && parseRate(value()) === null
          ? { kind: 'rate', message: TEXT.enterTheExchangeRateLike }
          : undefined,
      );
    },
    fieldOfCode: {
      AMOUNT_MUST_BE_POSITIVE: 'amount',
      CATEGORY_KIND_MISMATCH: 'categoryId',
      CATEGORY_NAME_TAKEN: 'categoryName',
      TRANSFER_SAME_ACCOUNT: 'toAccountId',
    },
    send: () => this.save(),
  });

  protected readonly busy = this.form.busy;

  protected readonly transfer = computed(() => this.form.model().type === 'TRANSFER');
  /** Una archivada solo si el movimiento que se edita ya la tenía. */
  protected readonly accounts = computed(() => {
    const { original } = this.start();
    return this.known().filter(
      ({ id, archived }) =>
        (!archived && !isNew(id)) || id === original?.accountId || id === original?.toAccountId,
    );
  });
  /** De dónde puede salir: una tarjeta no se paga con otra tarjeta ni consigo misma. La ya elegida no se quita. */
  protected readonly origins = computed(() => {
    const { type, accountId, toAccountId } = this.form.model();
    const named = (id: string) => this.catalog().names.get(id) ?? '';
    if (type === 'TRANSFER') {
      return this.accounts()
        .filter(({ id }) => id === accountId || !this.isCard(toAccountId) || !this.isCard(id))
        .map(({ id }) => ({ id, label: named(id) }));
    }
    // Una tarjeta sale una sola vez, con la moneda elegida
    const card = this.cardOf(accountId);
    const listed = new Set(this.accounts().map(({ id }) => id));
    return this.accounts()
      .filter(({ mainCardId }) => !mainCardId || !listed.has(mainCardId))
      .map(({ id }) => ({ id: id === card?.id ? accountId : id, label: named(id) }));
  });
  /** En qué moneda se compró con la tarjeta: cada una es una cuenta suya. */
  protected readonly coins = computed(() => {
    const { type, accountId } = this.form.model();
    const card = type === 'TRANSFER' ? undefined : this.cardOf(accountId);
    return card
      ? this.known()
          .filter(
            ({ id, mainCardId, archived }) =>
              id === card.id || (mainCardId === card.id && (!archived || id === accountId)),
          )
          .map(({ id, currency }) => {
            const word = currencyWord(currency);
            const named = word[0].toUpperCase() + word.slice(1);
            return { id, currency, label: word === currency ? word : `${named} (${currency})` };
          })
      : [];
  });
  protected readonly projects = computed(() =>
    this.catalog().projects.filter(
      ({ id, status }) =>
        (status !== 'DONE' && status !== 'CANCELLED') || id === this.start().original?.projectId,
    ),
  );
  protected readonly asksProject = computed(
    () => this.form.model().type === 'EXPENSE' && this.projects().length > 0,
  );
  /** Creadas o reactivadas desde aquí: aún no están en lo que se pidió al abrir. */
  private readonly added = signal<readonly Category[]>([]);
  private readonly allCategories = computed(() => [
    ...this.catalog().categories.filter(({ id }) => !this.added().some((own) => own.id === id)),
    ...this.added(),
  ]);
  protected readonly creating = computed(
    () => !this.transfer() && this.form.model().categoryId === NEW_CATEGORY,
  );
  protected readonly categories = computed(() => {
    const { type } = this.form.model();
    if (type === 'TRANSFER') {
      return [];
    }
    return categoryChoices(this.allCategories(), type, this.start().original?.categoryId);
  });
  /** De este tipo. Se pide el nombre directamente, sin una lista vacía. */
  protected readonly noCategories = computed(
    () => !this.transfer() && this.categories().length === 0,
  );
  private openedByItself = false;
  protected readonly categoryError = computed(() => {
    const state = this.form.fields.categoryId();
    return state.touched() && state.dirty() ? (state.errors().at(0)?.message ?? '') : '';
  });

  /** La segunda moneda que se activó al guardar: aún no está en lo que se pidió al abrir. */
  private readonly joined = signal<Account | null>(null);
  /** Las cuentas y, en cada tarjeta que aún no la usó, su otra moneda: se activa al guardar la primera compra. */
  private readonly known = computed((): readonly Account[] => {
    const joined = this.joined();
    const accounts = [
      ...this.catalog().accounts.filter(({ id }) => id !== joined?.id),
      ...(joined ? [joined] : []),
    ];
    const missing = accounts.flatMap((card): Account[] => {
      const currency = otherCurrency(card.currency, this.base());
      const taken = accounts.some(
        ({ mainCardId, archived }) => mainCardId === card.id && !archived,
      );
      return card.type === 'CREDIT_CARD' && !card.mainCardId && !card.archived && currency && !taken
        ? [{ ...card, id: NEW_CURRENCY + card.id, currency, mainCardId: card.id }]
        : [];
    });
    return [...accounts, ...missing];
  });

  private readonly context = computed<EntryContext>(() => ({
    accounts: this.known(),
    base: this.base(),
    original: this.start().original,
    projects: this.projects().length > 0,
  }));
  protected readonly money = computed(() => currencies(this.form.model(), this.context()));
  /** Con tarjeta no se sabe aún a cuánto lo cobrará el banco. */
  protected readonly card = computed(() => this.isCard(this.form.model().accountId));
  private readonly rate = computed(() => effectiveRate(this.form.model(), this.context()));
  protected readonly impliedRate = computed(() => rateText(this.rate()));
  protected readonly inBase = computed(() => {
    const amount = parseAmount(this.form.model().amount);
    const rate = this.rate();
    return amount && rate ? Math.round(amount * rate * 100) / 100 : null;
  });

  /** El que se propone: el suyo si se edita y, si no, el último guardado a esa fecha. */
  private readonly proposed = computed(() => {
    const { from, asksRate } = this.money();
    if (!from || !asksRate) {
      return null;
    }
    const { original } = this.start();
    return rateText(
      original?.currency === from && original.exchangeRate
        ? original.exchangeRate
        : suggestedRate(this.catalog().rates, from, this.base(), this.form.model().date),
    );
  });
  private lastProposed: { currency?: string; text: string } = { text: '' };

  /** La tarjeta que se está pagando ahora. Un pago pendiente aún no paga ninguna cuota. */
  protected readonly paidCard = computed(() => {
    const entry = this.form.model();
    return !this.start().original && !entry.pending && cardRole(entry, this.known()) === 'payment'
      ? this.known().find(({ id }) => id === entry.toAccountId)
      : undefined;
  });
  private readonly plans = resource({
    params: () => (this.active.hasModule('INSTALLMENTS') ? this.paidCard()?.id : undefined),
    loader: () => firstValueFrom(this.api.invoke(listPlans)),
  });
  /** Si no se pudieron leer, el pago se guarda igual y las cuotas se marcan en Cuotas. */
  protected readonly cardPlans = computed(() => {
    const card = this.paidCard();
    return card && this.plans.hasValue()
      ? this.plans.value().filter((p) => p.cardAccountId === card.id && p.status === 'ACTIVE')
      : [];
  });
  protected readonly outside = computed(() =>
    outsideInstallments(
      this.catalog().balances.get(this.paidCard()?.id ?? '') ?? 0,
      this.cardPlans(),
    ),
  );
  private covered: readonly Due[] = [];

  /** El monto va en rojo si suma en los egresos: con tarjeta depende del ajuste del espacio. */
  protected readonly spends = computed(() => {
    const entry = this.form.model();
    const role = cardRole(entry, this.known());
    const onPayment = countsOnPayment(this.active.workspace()?.cardAccountingMode);
    return role ? (role === 'payment') === onPayment : entry.type === 'EXPENSE';
  });

  protected readonly explained = computed(() => {
    const entry = this.form.model();
    const role = cardRole(entry, this.known());
    const onPayment = countsOnPayment(this.active.workspace()?.cardAccountingMode);
    const named = (id: string) =>
      this.catalog().names.get(this.cardOf(id)?.id ?? id) ?? TEXT.theCard;
    if (role === 'purchase') {
      return {
        lead: TEXT.cardPurchase,
        help: onPayment
          ? TEXT.increasesWhatYouOweOn(named(entry.accountId))
          : TEXT.purchaseIncreasesDebt(named(entry.accountId)),
      };
    }
    if (role === 'payment') {
      return {
        lead: TEXT.cardPayment,
        help: onPayment
          ? TEXT.itsAnExpenseItLowers(named(entry.toAccountId))
          : TEXT.lowersWhatYouOweOn(named(entry.toAccountId)),
      };
    }
    return TYPES.find(({ value }) => value === entry.type) ?? TYPES[0];
  });

  private readonly warned = signal<Transaction | null>(null);
  /** El aviso de repetido, mientras siga siendo cierto con lo que hay escrito. */
  protected readonly repeated = computed(() => {
    const known = this.warned();
    return known && looksSame(known, toInput(this.form.model(), this.context())) ? known : null;
  });

  constructor() {
    effect(() => this.working.emit(this.busy()));
    // Lo que la persona escribió no se toca, salvo que cambie de moneda
    effect(() => {
      const text = this.proposed();
      const currency = this.money().from;
      untracked(() => {
        if (text === null) {
          return;
        }
        const { exchangeRate } = this.form.model();
        const own =
          currency === this.lastProposed.currency && exchangeRate !== this.lastProposed.text;
        // Sin la comparación se escribiría a sí mismo sin parar
        if (!own && exchangeRate !== text) {
          this.form.model.update((value) => ({ ...value, exchangeRate: text }));
        }
        this.lastProposed = { currency, text };
      });
    });
    // La moneda sin activar solo sirve para comprar
    effect(() => {
      const { type, accountId } = this.form.model();
      if (type === 'TRANSFER' && isNew(accountId)) {
        this.payIn(accountId.slice(NEW_CURRENCY.length));
      }
    });
    // Una categoría de egreso no vale para un ingreso, y sin ninguna se pasa a crear la primera
    effect(() => {
      const { type, categoryId } = this.form.model();
      if (this.noCategories()) {
        this.openedByItself = true;
        if (categoryId !== NEW_CATEGORY) {
          this.form.model.update((value) => ({ ...value, categoryId: NEW_CATEGORY }));
        }
        return;
      }
      if (type !== 'TRANSFER' && this.openedByItself) {
        this.openedByItself = false;
        if (categoryId === NEW_CATEGORY) {
          this.form.model.update((value) => ({ ...value, categoryId: '' }));
          return;
        }
      }
      if (
        type !== 'TRANSFER' &&
        categoryId &&
        categoryId !== NEW_CATEGORY &&
        !this.categories().some((c) => c.id === categoryId)
      ) {
        this.form.model.update((value) => ({ ...value, categoryId: '' }));
      }
    });
    // El diálogo se abrió antes de tener los datos: el foco se pone ahora
    afterNextRender(() => this.amountBox().nativeElement.focus());
  }

  ngOnInit(): void {
    const { original } = this.start();
    this.form.model.set(original ? this.read(original) : this.blank());
  }

  private read(original: Transaction): Entry {
    const to = this.known().find(({ id }) => id === original.toAccountId);
    return {
      type: original.type,
      amount: amountText(original.amount, original.currency),
      accountId: original.accountId,
      toAccountId: original.toAccountId ?? '',
      toAmount: amountText(original.toAmount, to?.currency ?? original.currency),
      exchangeRate: '',
      date: original.date,
      categoryId: original.categoryId ?? '',
      categoryName: '',
      note: original.note ?? '',
      projectId: original.projectId ?? '',
      pending: original.status === 'PLANNED',
    };
  }

  /** La tarjeta de esa cuenta, sea la principal o su segunda moneda. */
  private cardOf(accountId: string): Account | undefined {
    const account = this.known().find(({ id }) => id === accountId);
    return account?.type === 'CREDIT_CARD'
      ? (this.known().find(({ id }) => id === account.mainCardId) ?? account)
      : undefined;
  }

  protected payIn(accountId: string): void {
    this.form.model.update((value) => ({ ...value, accountId }));
  }

  /** Queda activada: si después falla el movimiento, al reintentar ya está. */
  private async joinCurrency(): Promise<void> {
    const { accountId } = this.form.model();
    const wanted = this.known().find(({ id }) => id === accountId);
    if (!wanted?.mainCardId || !isNew(accountId)) {
      return;
    }
    const joined = await firstValueFrom(
      this.api.invoke(enableExtraCurrency, {
        accountId: wanted.mainCardId,
        body: { currency: wanted.currency },
      }),
    );
    this.joined.set(joined);
    this.payIn(joined.id);
  }

  private isCard(accountId: string): boolean {
    return this.known().some(({ id, type }) => id === accountId && type === 'CREDIT_CARD');
  }

  private blank(): Entry {
    const { type = 'EXPENSE', accountId, toAccountId = '', arrives } = this.start();
    const to = this.known().find(({ id }) => id === toAccountId);
    const usable = this.accounts().filter(({ id }) => id !== toAccountId);
    const money = usable.filter((account) => account.type !== 'CREDIT_CARD');
    // Para pagar una tarjeta, mejor una cuenta de su misma moneda
    const from =
      usable.find(({ id }) => id === accountId) ??
      money.find(({ currency }) => currency === (to?.currency ?? this.base())) ??
      money.at(0) ??
      // Sin otra cuenta, mejor ninguna que proponer pagar con una tarjeta
      (this.isCard(toAccountId) ? undefined : usable.at(0));
    const arrival = to && arrives ? amountText(arrives, to.currency) : '';
    const sameCurrency = from?.currency === to?.currency;
    return {
      type,
      amount: sameCurrency ? arrival : '',
      accountId: from?.id ?? '',
      toAccountId,
      toAmount: sameCurrency ? '' : arrival,
      exchangeRate: '',
      date: this.today(),
      categoryId: '',
      categoryName: '',
      note: '',
      projectId: '',
      pending: false,
    };
  }

  /** Las cuotas elegidas proponen el monto, mientras la persona no escriba el suyo. */
  protected covers(dues: readonly Due[]): void {
    this.covered = dues;
    const { currency = this.base() } = this.paidCard() ?? {};
    const sum = dues.reduce((all, { installment }) => all + installment.estimatedAmount, 0);
    const text = amountText(this.outside() + sum || undefined, currency);
    const field = this.money().asksToAmount ? 'toAmount' : 'amount';
    if (this.form.fields[field]().dirty() || this.form.model()[field] === text) {
      return;
    }
    this.form.model.update((value) => ({ ...value, [field]: text }));
  }

  /** El pago ya está guardado: si alguna no se pudo marcar, se dice y no se repite el pago. */
  private async markCovered(paymentTransactionId: string): Promise<boolean> {
    let marked = true;
    for (const { plan, installment } of this.cardPlans().length > 0 ? this.covered : []) {
      try {
        await firstValueFrom(
          this.api.invoke(markInstallment, {
            planId: plan.id,
            number: installment.number,
            body: { paid: true, paymentTransactionId },
          }),
        );
      } catch (error) {
        if (!(error instanceof ApiError)) throw error;
        marked &&= error.code === 'INSTALLMENT_ALREADY_PAID';
      }
    }
    return marked;
  }

  protected describe({ type, amount, currency, date, note }: Transaction): string {
    const kinds = { EXPENSE: TEXT.anExpense, INCOME: TEXT.anIncome, TRANSFER: TEXT.aTransfer };
    const what = TEXT.of(kinds[type], formatMoney(amount, currency));
    const detail = note ? TEXT.withNote(note) : '';
    return TEXT.youAlreadyRecordedOnIn(what, formatDate(date), detail);
  }

  private async save(): Promise<void> {
    const { original } = this.start();
    if (await this.mayBeRepeated(toInput(this.form.model(), this.context()))) {
      return;
    }
    // Después del aviso: si la persona no sigue, no queda una categoría sin usar
    if (this.creating()) {
      await this.createCategory();
    }
    await this.joinCurrency();
    const body = toInput(this.form.model(), this.context());
    const saved = original
      ? await this.update(original, body)
      : await firstValueFrom(
          this.api.invoke(createTransaction, {
            'Idempotency-Key': this.attempt.keyFor(body),
            body,
          }),
        );
    await this.rememberRate(body);
    const marked = original ? true : await this.markCovered(saved.id);
    this.toaster.show(
      !marked
        ? TEXT.thePaymentWasSavedBut
        : original
          ? TEXT.changesSaved
          : staysOnCard(saved, this.known(), this.active.workspace()?.cardAccountingMode)
            ? TEXT.purchaseSavedYouCanSee
            : TEXT.transactionSaved,
    );
    this.transactions.notify();
    this.done.emit();
  }

  /** Con la versión que se abrió: si otra persona lo cambió mientras tanto, el servidor no deja borrar su cambio. */
  private async update(original: Transaction, body: TransactionInput): Promise<Transaction> {
    const { id: transactionId, version } = original;
    this.changed.set(false);
    try {
      return await firstValueFrom(
        this.api.invoke(updateTransaction, { transactionId, body: { ...body, version } }),
      );
    } catch (error) {
      if (!(error instanceof ApiError) || error.code !== 'TRANSACTION_CHANGED') {
        this.unsure ||= mayHaveArrived(error);
        throw error;
      }
      if (this.unsure) {
        // Tras un corte de red puede ser el cambio de esta misma persona, que sí había llegado
        const latest = await firstValueFrom(this.api.invoke(getTransaction, { transactionId }));
        if (toldBy(latest, body)) {
          return latest;
        }
      }
      this.changed.set(true);
      this.transactions.notify();
      throw error;
    }
  }

  /** Vuelve a abrirlo como está ahora. */
  protected async loadLatest(): Promise<void> {
    const { original } = this.start();
    if (!original || this.busy()) {
      return;
    }
    try {
      const transactionId = original.id;
      const latest = await firstValueFrom(this.api.invoke(getTransaction, { transactionId }));
      this.done.emit();
      await this.transactions.open({ ...this.start(), original: latest });
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      this.toaster.show(error.message);
    }
  }

  /** Queda elegida: si después falla el movimiento, al reintentar no se crea otra vez. */
  private async createCategory(): Promise<void> {
    const { type, categoryName } = this.form.model();
    const kind: CategoryKind = type === 'INCOME' ? 'INCOME' : 'EXPENSE';
    const chosen = await categoryNamed(this.api, this.allCategories(), kind, categoryName);
    this.added.update((all) => [...all, chosen]);
    this.form.model.update((value) => ({ ...value, categoryId: chosen.id, categoryName: '' }));
  }

  /** Avisa una vez. No pregunta si es un reintento: el «repetido» sería el mismo, que sí llegó. */
  private async mayBeRepeated(body: TransactionInput): Promise<boolean> {
    const { original } = this.start();
    if (
      this.repeated() ||
      this.attempt.isRetry(body) ||
      isNew(body.accountId) ||
      (original && looksSame(original, body))
    ) {
      return false;
    }
    try {
      const { date, accountId, type } = body;
      const { items } = await firstValueFrom(
        this.api.invoke(listTransactions, { from: date, to: date, accountId, type, limit: 200 }),
      );
      const known = items.find((item) => item.id !== original?.id && looksSame(item, body));
      this.warned.set(known ?? null);
      return known !== undefined;
    } catch (error) {
      // Es solo una ayuda: si no se puede comprobar, no impide guardar
      if (!(error instanceof ApiError)) throw error;
      return false;
    }
  }

  private async rememberRate({ exchangeRate: rate, date }: TransactionInput): Promise<void> {
    const { from } = this.money();
    if (!from || !rate || rate === this.start().original?.exchangeRate) {
      return;
    }
    const body = { fromCurrency: from, toCurrency: this.base(), date, rate };
    await rememberRate(this.api, this.catalog().rates, body, this.today());
  }

  private short(available: number): string {
    const { accountId } = this.form.model();
    return shortMessage(
      this.catalog().names.get(accountId) ?? '',
      available,
      this.money().from ?? this.base(),
    );
  }

  protected remove(): void {
    const { original } = this.start();
    if (!original || this.busy()) {
      return;
    }
    this.transactions.askToRemove(original, () => this.done.emit(), this.start().card);
  }

  protected cancel(): void {
    if (!this.busy()) {
      this.done.emit();
    }
  }
}
