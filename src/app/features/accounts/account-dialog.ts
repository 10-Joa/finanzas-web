import { DIALOG_DATA, Dialog, DialogRef } from '@angular/cdk/dialog';
import { Component, computed, inject, signal } from '@angular/core';
import {
  FormField,
  FormRoot,
  SchemaPath,
  maxLength,
  required,
  validate,
} from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { AccountRow, openingFor } from '../../core/accounts/overview';
import { optionalAmount } from '../../core/forms/amount-rules';
import { apiForm } from '../../core/forms/api-form';
import { ApiError } from '../../core/http/api-error';
import { ActiveWorkspace } from '../../core/workspace/active-workspace';
import { bankHost } from './bank-link';
import { Api } from '../../shared/api/api';
import {
  accountBalances,
  createAccount,
  createAccountType,
  deleteAccount,
  enableExtraCurrency,
  listAccounts,
  restoreAccount,
  updateAccount,
} from '../../shared/api/functions';
import { Account, AccountInput, CustomAccountType } from '../../shared/api/models';
import { amountText, parseAmount } from '../../shared/format/amounts';
import { ACCOUNT_TYPE_LABELS } from '../../shared/format/labels';
import { formatMoney } from '../../shared/format/money';
import { currencyWord, otherCurrency } from '../../shared/format/currency-word';
import { currencyChoices } from '../../shared/format/regional';
import { DialogFrame, PLAIN_DIALOG } from '../../shared/ui/dialog-frame';
import { DisplayableError, ErrorMessage } from '../../shared/ui/error-message';
import { Control, Field } from '../../shared/ui/field';
import { SubmitButton } from '../../shared/ui/submit-button';
import { Toaster } from '../../shared/ui/toast';
import { DeleteAccountDialog, DeleteAccountData } from './delete-account-dialog';
import { Value, texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    enterADayFrom1: 'Escribe un día del 1 al 31.',
    editAccount: 'Editar cuenta',
    newAccount: 'Nueva cuenta',
    nameIt: 'Nombre',
    eGWallet: 'Ej.: Billetera',
    type: 'Tipo',
    createType: '+ Crear tipo…',
    newTypeName: 'Nombre del nuevo tipo',
    eGDigitalWalletInvestment: 'Ej.: Billetera digital, Inversión',
    currency: 'Moneda',
    limitOptional: 'Límite (opcional)',
    bankLinkOptional: 'Enlace al banco (opcional)',
    itMustStartWithHttps: 'Debe ser una dirección que empiece por https://',
    closingDayOptional: 'Día de corte (opcional)',
    dueDayOptional: 'Día de pago (opcional)',
    debtInToday: (word: Value) => `Deuda actual en ${word} (opcional)`,
    thatDebtGoesApart:
      'Va aparte: en Cuentas ves las dos deudas y el total. Al anotar una compra eliges la moneda.',
    theseAreTheUsualClosing:
      'Corte y pago son los de siempre; puedes ajustarlos mes a mes en el estado de cuenta.',
    yourTransactionsDontChangeAnd:
      'Tus movimientos no cambian, y no se anota como gasto ni como ingreso. Si gastaste o recibiste ese dinero y quieres verlo en el Resumen, no lo cambies aquí: anótalo en «+ Movimiento».',
    youAlreadyHaveWithThat: (name: Value) =>
      `Ya tienes «${name}» de ese tipo y moneda, pero está archivada. Escribe otro nombre arriba, o:`,
    reactivateIt: 'Reactivarla',
    deleteItToUseIts: 'Borrarla para usar su nombre',
    deleteIt: 'Eliminar',
    cancel: 'Cancelar',
    save: 'Guardar',
    createAccount: 'Crear cuenta',
    enterTheAccountName: 'Escribe el nombre de la cuenta.',
    useUpTo80Characters: 'Usa hasta 80 caracteres.',
    enterTheTypeName: 'Escribe el nombre del tipo.',
    useUpTo40Characters: 'Usa hasta 40 caracteres.',
    enterHowMuchThereIs: 'Escribe cuánto hay hoy.',
    currentDebt: 'Deuda actual',
    currentBalance: 'Saldo actual',
    openingBalance: 'Saldo inicial',
    theDebt: 'La deuda',
    theBalance: 'El saldo',
    willGoFromTo: (what: Value, balance: Value, written: Value) =>
      `${what} pasará de ${balance} a ${written}.`,
    willBe: (what: Value, written: Value) => `${what} será ${written}.`,
    changesSaved: 'Cambios guardados.',
    isReady: (name: Value) => `«${name}» está lista.`,
    isActiveAgainWithIts: (name: Value) => `«${name}» vuelve a estar activa, con sus movimientos.`,
  },
  en: {
    enterADayFrom1: 'Enter a day from 1 to 31.',
    editAccount: 'Edit account',
    newAccount: 'New account',
    nameIt: 'Name',
    eGWallet: 'e.g., Wallet',
    type: 'Type',
    createType: '+ Create type…',
    newTypeName: 'New type name',
    eGDigitalWalletInvestment: 'e.g., Digital wallet, Investments',
    currency: 'Currency',
    limitOptional: 'Credit limit (optional)',
    bankLinkOptional: 'Bank website (optional)',
    itMustStartWithHttps: 'Enter an address that starts with https://',
    closingDayOptional: 'Closing day (optional)',
    dueDayOptional: 'Due day (optional)',
    debtInToday: (word: Value) => `Amount owed today in ${word} (optional)`,
    thatDebtGoesApart:
      'It’s tracked separately. Accounts shows both debts and the total, and you choose the currency for each purchase.',
    theseAreTheUsualClosing:
      'These are your usual closing and due days. You can adjust them for any month in the statement.',
    yourTransactionsDontChangeAnd:
      'This won’t change your transactions or count as an expense or income. If you spent or received that money and want it in Summary, don’t edit it here: add it with “+ Transaction”.',
    youAlreadyHaveWithThat: (name: Value) =>
      `You already have “${name}” with that type and currency, but it’s archived. Enter another name above, or:`,
    reactivateIt: 'Unarchive it',
    deleteItToUseIts: 'Delete it to use its name',
    deleteIt: 'Delete',
    cancel: 'Cancel',
    save: 'Save',
    createAccount: 'Create account',
    enterTheAccountName: 'Enter an account name.',
    useUpTo80Characters: 'Use up to 80 characters.',
    enterTheTypeName: 'Enter a name for the type.',
    useUpTo40Characters: 'Use up to 40 characters.',
    enterHowMuchThereIs: 'Enter today’s amount.',
    currentDebt: 'Amount owed today',
    currentBalance: 'Current balance',
    openingBalance: 'Opening balance',
    theDebt: 'The amount owed',
    theBalance: 'The balance',
    willGoFromTo: (what: Value, balance: Value, written: Value) =>
      `${what} will go from ${balance} to ${written}.`,
    willBe: (what: Value, written: Value) => `${what} will be ${written}.`,
    changesSaved: 'Changes saved.',
    isReady: (name: Value) => `“${name}” is ready.`,
    isActiveAgainWithIts: (name: Value) => `“${name}” is back, with all its transactions.`,
  },
});

const nameKey = (name: string) => name.trim().toLowerCase();

/** En la lista de tipos: crear uno. Los propios van por su id y los de la app por su código. */
const NEW_TYPE = 'NEW';

export interface AccountDialogData {
  /** La que se edita. Sin ella se crea una. */
  account?: AccountRow;
  types: readonly CustomAccountType[];
  labels: ReadonlyMap<string, string>;
}

function dayOfMonth(path: SchemaPath<string>): void {
  validate(path, ({ value }) =>
    value().trim() && !/^([1-9]|[12]\d|3[01])$/.test(value().trim())
      ? { kind: 'day', message: TEXT.enterADayFrom1 }
      : undefined,
  );
}

/** Crear una cuenta, o editarla si llega en los datos. Se cierra con `'delete'` si la persona quiere eliminarla. */
@Component({
  selector: 'app-account-dialog',
  imports: [Control, DialogFrame, ErrorMessage, Field, FormField, FormRoot, SubmitButton],
  template: `
    <app-dialog-frame [heading]="account ? t.editAccount : t.newAccount" [busy]="busy()">
      <form class="form" [formRoot]="form.fields">
        <div class="pair">
          <app-field [label]="t.nameIt">
            <input
              appControl
              autocomplete="off"
              [placeholder]="t.eGWallet"
              [formField]="form.fields.name"
            />
          </app-field>
          <app-field [label]="t.type">
            <select appControl [formField]="form.fields.type">
              @for (type of builtIn; track type) {
                <option [value]="type">{{ typeLabels[type] }}</option>
              }
              @for (type of types(); track type.id) {
                <option [value]="type.id">{{ type.name }}</option>
              }
              <option [value]="newType">{{ t.createType }}</option>
            </select>
          </app-field>
          @if (form.model().type === newType) {
            <app-field class="wide" [label]="t.newTypeName">
              <input
                appControl
                autocomplete="off"
                [placeholder]="t.eGDigitalWalletInvestment"
                [formField]="form.fields.typeName"
              />
            </app-field>
          }
          <app-field [label]="t.currency">
            <select appControl [formField]="form.fields.currency">
              @for (currency of currencies; track currency.value) {
                <option [value]="currency.value">{{ currency.label }}</option>
              }
            </select>
          </app-field>
          <app-field [label]="balanceLabel()">
            <input
              appControl
              inputmode="decimal"
              autocomplete="off"
              placeholder="0.00"
              [formField]="form.fields.balance"
            />
          </app-field>
          @if (isCard()) {
            <app-field [label]="t.limitOptional">
              <input
                appControl
                inputmode="decimal"
                autocomplete="off"
                placeholder="3,000.00"
                [formField]="form.fields.limit"
              />
            </app-field>
            <app-field [label]="t.bankLinkOptional">
              <input
                appControl
                type="url"
                inputmode="url"
                autocomplete="off"
                placeholder="https://"
                [formField]="form.fields.paymentUrl"
              />
            </app-field>
            <app-field [label]="t.closingDayOptional">
              <input
                appControl
                inputmode="numeric"
                autocomplete="off"
                placeholder="20"
                [formField]="form.fields.closingDay"
              />
            </app-field>
            <app-field [label]="t.dueDayOptional">
              <input
                appControl
                inputmode="numeric"
                autocomplete="off"
                placeholder="15"
                [formField]="form.fields.dueDay"
              />
            </app-field>
          }
        </div>
        @if (isCard()) {
          <p class="hint">
            {{ t.theseAreTheUsualClosing }}
          </p>
          @if (other(); as currency) {
            <app-field [label]="t.debtInToday(word(currency))">
              <input
                appControl
                inputmode="decimal"
                autocomplete="off"
                placeholder="0.00"
                [formField]="form.fields.otherDebt"
              />
            </app-field>
            <p class="hint">{{ t.thatDebtGoesApart }}</p>
          }
        }
        @if (correction(); as text) {
          <p class="notice">
            <strong>{{ text }}</strong> {{ t.yourTransactionsDontChangeAnd }}
          </p>
        }
        <div role="alert">
          @if (twin(); as archived) {
            <div class="notice">
              <p>
                {{ t.youAlreadyHaveWithThat(archived.name) }}
              </p>
              <div class="choices">
                @if (!account) {
                  <button type="button" class="btn" (click)="restore(archived)">
                    {{ t.reactivateIt }}
                  </button>
                }
                @if (active.isOwner()) {
                  <button type="button" class="btn btn-danger" (click)="purge(archived)">
                    {{ t.deleteItToUseIts }}
                  </button>
                }
              </div>
            </div>
          }
        </div>
        <app-error-message [error]="form.error() ?? error()" />
        <div class="actions">
          @if (account) {
            <button type="button" class="btn btn-danger first" (click)="remove()">
              {{ t.deleteIt }}
            </button>
          }
          <button
            type="button"
            class="btn"
            [attr.aria-disabled]="busy() || null"
            (click)="cancel()"
          >
            {{ t.cancel }}
          </button>
          <app-submit-button
            [label]="account ? t.save : t.createAccount"
            [busy]="busy()"
            [wait]="form.wait()"
          />
        </div>
      </form>
    </app-dialog-frame>
  `,
  styles: `
    .wide {
      grid-column: 1 / -1;
    }
    .notice {
      margin: 0;
      overflow-wrap: anywhere;
    }
    .choices {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
      margin-block-start: var(--space-2);
    }
    .first {
      margin-inline-end: auto;
    }
  `,
})
export class AccountDialog {
  protected readonly t = TEXT;
  private readonly api = inject(Api);
  private readonly dialogs = inject(Dialog);
  private readonly dialog = inject<DialogRef<'delete'>>(DialogRef);
  private readonly toaster = inject(Toaster);
  protected readonly active = inject(ActiveWorkspace);
  private readonly data = inject<AccountDialogData>(DIALOG_DATA);
  protected readonly account = this.data.account;

  protected readonly builtIn = ['CASH', 'SAVINGS', 'CREDIT_CARD'] as const;
  protected readonly newType = NEW_TYPE;
  protected readonly types = signal(this.data.types);
  protected readonly typeLabels = ACCOUNT_TYPE_LABELS;
  private readonly initial = this.read(this.account);
  protected readonly currencies = currencyChoices(this.initial.currency);

  private readonly archivedTwin = signal<Account | null>(null);
  private readonly working = signal(false);
  /** Ya se creó, pero falló su otra moneda: al reintentar no se crea otra vez. */
  private created?: string;
  protected readonly error = signal<DisplayableError | null>(null);

  protected readonly form = apiForm({
    initial: this.initial,
    rules: (path) => {
      required(path.name, { message: TEXT.enterTheAccountName });
      maxLength(path.name, 80, { message: TEXT.useUpTo80Characters });
      validate(path.typeName, ({ value, valueOf }) =>
        valueOf(path.type) !== NEW_TYPE
          ? undefined
          : !value().trim()
            ? { kind: 'required', message: TEXT.enterTheTypeName }
            : value().trim().length > 40
              ? { kind: 'maxLength', message: TEXT.useUpTo40Characters }
              : undefined,
      );
      optionalAmount(path.balance, () => this.form.model().currency, this.initial.balance);
      // Vacío no es cero: al editar dejaría la cuenta sin dinero
      validate(path.balance, ({ value }) =>
        this.account && !value().trim()
          ? { kind: 'required', message: TEXT.enterHowMuchThereIs }
          : undefined,
      );
      optionalAmount(path.limit, () => this.form.model().currency);
      validate(path.paymentUrl, ({ value }) =>
        value().trim() && bankHost(value().trim()) === null
          ? { kind: 'https', message: TEXT.itMustStartWithHttps }
          : undefined,
      );
      dayOfMonth(path.closingDay);
      dayOfMonth(path.dueDay);
      optionalAmount(path.otherDebt, () => this.other() ?? '', this.initial.otherDebt);
    },
    fieldOfCode: { ACCOUNT_NAME_TAKEN: 'name', ACCOUNT_TYPE_NAME_TAKEN: 'typeName' },
    send: () => this.save(),
  });
  protected readonly busy = computed(() => this.form.busy() || this.working());
  protected readonly isCard = computed(() => this.form.model().type === 'CREDIT_CARD');
  protected readonly word = currencyWord;
  /** La otra moneda que puede aceptar una tarjeta: la que ya tiene, dólares, o la del espacio si la tarjeta es en dólares. */
  protected readonly other = computed(() => {
    const { currency } = this.form.model();
    const base = this.active.workspace()?.baseCurrency;
    const other = this.account?.extra?.currency ?? otherCurrency(currency, base);
    return this.isCard() && other !== currency ? other : undefined;
  });
  /** Cambiar el nombre, el tipo o la moneda quita el aviso. */
  protected readonly twin = computed(() => {
    const twin = this.archivedTwin();
    return twin && this.looksLike(twin) ? twin : null;
  });
  private readonly sameKind = computed(
    () => this.isCard() === (this.account?.type === 'CREDIT_CARD'),
  );
  /** Al crear es con cuánto empieza; al editar, cuánto hay hoy. */
  protected readonly balanceLabel = computed(() =>
    this.isCard() ? TEXT.currentDebt : this.account ? TEXT.currentBalance : TEXT.openingBalance,
  );
  /** Lo escrito, con el signo del servidor: una deuda es un saldo negativo. */
  private readonly written = computed(() => {
    const amount = parseAmount(this.form.model().balance);
    return amount && this.isCard() ? -amount : amount;
  });
  /** Cómo quedará el saldo, mientras se escribe. */
  protected readonly correction = computed(() => {
    const written = this.written();
    if (!this.account || written === null || written === this.account.balance) {
      return null;
    }
    const { currency } = this.form.model();
    const says = (balance: number) =>
      formatMoney(balance && this.isCard() ? -balance : balance, currency);
    const what = this.isCard() ? TEXT.theDebt : TEXT.theBalance;
    // Si pasa a ser tarjeta, o deja de serlo, lo de antes se leería con el signo cambiado
    return this.sameKind()
      ? TEXT.willGoFromTo(what, says(this.account.balance), says(written))
      : TEXT.willBe(what, says(written));
  });

  private read(account: AccountRow | undefined) {
    const currency = account?.currency ?? this.active.workspace()?.baseCurrency ?? 'PEN';
    // Una deuda se guarda en negativo, pero se escribe y se lee en positivo
    const balance =
      account?.type === 'CREDIT_CARD' && account.balance !== 0
        ? -account.balance
        : account?.balance;
    return {
      name: account?.name ?? '',
      type: account?.customTypeId ?? account?.type ?? 'CASH',
      typeName: '',
      currency,
      balance: amountText(balance, currency),
      limit: amountText(account?.creditLimit, currency),
      paymentUrl: account?.paymentUrl ?? '',
      closingDay: account?.closingDay?.toString() ?? '',
      dueDay: account?.dueDay?.toString() ?? '',
      otherDebt: account?.extra
        ? amountText(-account.extra.balance || 0, account.extra.currency)
        : '',
    };
  }

  /** `type` y `customTypeId` de lo elegido en la lista. */
  private chosenType(): Pick<AccountInput, 'type' | 'customTypeId'> {
    const value = this.form.model().type;
    const type = this.builtIn.find((known) => known === value);
    return type ? { type } : { type: 'CUSTOM', customTypeId: value };
  }

  /** Dos cuentas pueden llamarse igual si cambia el tipo o la moneda. */
  private looksLike(known: Account): boolean {
    const { name, currency } = this.form.model();
    const { type, customTypeId } = this.chosenType();
    return (
      nameKey(known.name) === nameKey(name) &&
      known.currency === currency &&
      known.type === type &&
      known.customTypeId === customTypeId
    );
  }

  /**
   * El saldo inicial con el que la cuenta queda en lo escrito. Se calcula con lo que hay al guardar: si entró un movimiento
   * mientras tanto, o se reintenta, el saldo sigue siendo el que la persona escribió.
   */
  private async opening(): Promise<Pick<AccountInput, 'openingBalance'>> {
    if (!this.account) {
      return { openingBalance: this.written() ?? 0 };
    }
    // Un saldo en negativo no se puede escribir a mano: si sigue ahí, es el que tenía
    const written = this.written() ?? this.account.balance;
    // Sin tocar no se envía: el servidor conserva el suyo
    if (this.sameKind() && this.form.model().balance === this.initial.balance) {
      return {};
    }
    return { openingBalance: await this.openingOf(this.account, written) };
  }

  private async openingOf(
    { id, openingBalance, balance: known }: Omit<AccountRow, 'extra'>,
    written: number,
  ): Promise<number> {
    const [accounts, balances] = await Promise.all([
      firstValueFrom(this.api.invoke(listAccounts, { includeArchived: true })),
      firstValueFrom(this.api.invoke(accountBalances)),
    ]);
    const opening = accounts.find((one) => one.id === id)?.openingBalance;
    const balance = balances.find((one) => one.accountId === id)?.balance;
    return openingFor(written, opening ?? openingBalance, balance ?? known);
  }

  private async body(): Promise<AccountInput> {
    const value = this.form.model();
    const card = this.isCard();
    return {
      name: value.name.trim(),
      ...this.chosenType(),
      currency: value.currency,
      ...(await this.opening()),
      // No se ve en las demás cuentas, pero tampoco se pierde al guardarlas
      ...(value.paymentUrl.trim() ? { paymentUrl: value.paymentUrl.trim() } : {}),
      ...(card
        ? {
            creditLimit: parseAmount(value.limit) ?? undefined,
            closingDay: Number(value.closingDay) || undefined,
            dueDay: Number(value.dueDay) || undefined,
          }
        : {}),
    };
  }

  private async save(): Promise<void> {
    this.archivedTwin.set(null);
    this.error.set(null);
    if (this.form.model().type === NEW_TYPE) {
      await this.createType();
    }
    const body = await this.body();
    try {
      const { extra } = this.account ?? {};
      // Antes que la tarjeta: con otra moneda no puede cambiar la suya
      if (extra && !this.other()) {
        await firstValueFrom(this.api.invoke(deleteAccount, { accountId: extra.id }));
      }
      const id = this.account?.id ?? this.created;
      const saved = await firstValueFrom(
        id
          ? this.api.invoke(updateAccount, { accountId: id, body })
          : this.api.invoke(createAccount, { body }),
      );
      this.created = saved.id;
      await this.saveOther(saved.id);
    } catch (error) {
      const twin =
        error instanceof ApiError && error.code === 'ACCOUNT_NAME_TAKEN'
          ? await this.findArchived()
          : null;
      if (!twin) throw error;
      this.archivedTwin.set(twin);
      return;
    }
    this.toaster.show(this.account ? TEXT.changesSaved : TEXT.isReady(body.name));
    this.dialog.close();
  }

  private async saveOther(accountId: string): Promise<void> {
    const currency = this.other();
    const { otherDebt } = this.form.model();
    const extra = this.account?.extra;
    const balance = -(parseAmount(otherDebt) ?? 0) || 0;
    // Sin deuda no hace falta: se crea sola con la primera compra en esa moneda
    if (!currency || (extra ? otherDebt === this.initial.otherDebt : !balance)) {
      return;
    }
    const openingBalance = extra ? await this.openingOf(extra, balance) : balance;
    const body = { currency, openingBalance };
    await firstValueFrom(this.api.invoke(enableExtraCurrency, { accountId, body }));
  }

  /** Queda elegido: si después falla la cuenta, al reintentar no se crea otra vez. */
  private async createType(): Promise<void> {
    const body = { name: this.form.model().typeName.trim() };
    const created = await firstValueFrom(this.api.invoke(createAccountType, { body }));
    this.types.update((all) => [...all, created]);
    this.form.model.update((value) => ({ ...value, type: created.id, typeName: '' }));
  }

  private async findArchived(): Promise<Account | null> {
    const all = await firstValueFrom(this.api.invoke(listAccounts, { includeArchived: true }));
    return all.find((known) => known.archived && this.looksLike(known)) ?? null;
  }

  protected async restore(archived: Account): Promise<void> {
    if (this.busy()) {
      return;
    }
    this.working.set(true);
    this.error.set(null);
    try {
      await firstValueFrom(this.api.invoke(restoreAccount, { accountId: archived.id }));
      this.toaster.show(TEXT.isActiveAgainWithIts(archived.name));
      this.dialog.close();
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      this.error.set(error);
    } finally {
      this.working.set(false);
    }
  }

  protected purge(archived: Account): void {
    const data: DeleteAccountData = { account: archived, labels: this.data.labels };
    this.dialogs
      .open<'purged'>(DeleteAccountDialog, { ...PLAIN_DIALOG, data })
      .closed.subscribe((result) => {
        if (result === 'purged') {
          this.archivedTwin.set(null);
        }
      });
  }

  protected remove(): void {
    if (!this.busy()) {
      this.dialog.close('delete');
    }
  }

  protected cancel(): void {
    if (!this.busy()) {
      this.dialog.close();
    }
  }
}
