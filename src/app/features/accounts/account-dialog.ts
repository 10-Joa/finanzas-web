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
import { optionalAmount } from '../../core/forms/amount-rules';
import { apiForm } from '../../core/forms/api-form';
import { ApiError } from '../../core/http/api-error';
import { ActiveWorkspace } from '../../core/workspace/active-workspace';
import { Api } from '../../shared/api/api';
import {
  createAccount,
  createAccountType,
  listAccounts,
  restoreAccount,
  updateAccount,
} from '../../shared/api/functions';
import { Account, AccountInput, CustomAccountType } from '../../shared/api/models';
import { amountText, parseAmount } from '../../shared/format/amounts';
import { ACCOUNT_TYPE_LABELS } from '../../shared/format/labels';
import { currencyChoices } from '../../shared/format/regional';
import { DialogFrame, PLAIN_DIALOG } from '../../shared/ui/dialog-frame';
import { DisplayableError, ErrorMessage } from '../../shared/ui/error-message';
import { Control, Field } from '../../shared/ui/field';
import { SubmitButton } from '../../shared/ui/submit-button';
import { Toaster } from '../../shared/ui/toast';
import { DeleteAccountDialog, DeleteAccountData } from './delete-account-dialog';

const nameKey = (name: string) => name.trim().toLowerCase();

/** En la lista de tipos: crear uno. Los propios van por su id y los de la app por su código. */
const NEW_TYPE = 'NEW';

export interface AccountDialogData {
  /** La que se edita. Sin ella se crea una. */
  account?: Account;
  types: readonly CustomAccountType[];
  labels: ReadonlyMap<string, string>;
}

function dayOfMonth(path: SchemaPath<string>): void {
  validate(path, ({ value }) =>
    value().trim() && !/^([1-9]|[12]\d|3[01])$/.test(value().trim())
      ? { kind: 'day', message: 'Escribe un día del 1 al 31.' }
      : undefined,
  );
}

/** Crear una cuenta, o editarla si llega en los datos. Se cierra con `'delete'` si la persona quiere eliminarla. */
@Component({
  selector: 'app-account-dialog',
  imports: [Control, DialogFrame, ErrorMessage, Field, FormField, FormRoot, SubmitButton],
  template: `
    <app-dialog-frame [heading]="account ? 'Editar cuenta' : 'Nueva cuenta'" [busy]="busy()">
      <form class="form" [formRoot]="form.fields">
        <div class="pair">
          <app-field label="Nombre">
            <input
              appControl
              autocomplete="off"
              placeholder="Ej.: Billetera"
              [formField]="form.fields.name"
            />
          </app-field>
          <app-field label="Tipo">
            <select appControl [formField]="form.fields.type">
              @for (type of builtIn; track type) {
                <option [value]="type">{{ typeLabels[type] }}</option>
              }
              @for (type of types(); track type.id) {
                <option [value]="type.id">{{ type.name }}</option>
              }
              <option [value]="newType">+ Crear tipo…</option>
            </select>
          </app-field>
          @if (form.model().type === newType) {
            <app-field class="wide" label="Nombre del nuevo tipo">
              <input
                appControl
                autocomplete="off"
                placeholder="Ej.: Billetera digital, Inversión"
                [formField]="form.fields.typeName"
              />
            </app-field>
          }
          <app-field label="Moneda">
            <select appControl [formField]="form.fields.currency">
              @for (currency of currencies; track currency.value) {
                <option [value]="currency.value">{{ currency.label }}</option>
              }
            </select>
          </app-field>
          <app-field [label]="openingLabel()">
            <input
              appControl
              inputmode="decimal"
              autocomplete="off"
              placeholder="0.00"
              [formField]="form.fields.opening"
            />
          </app-field>
          @if (isCard()) {
            <app-field label="Límite (opcional)">
              <input
                appControl
                inputmode="decimal"
                autocomplete="off"
                placeholder="3,000.00"
                [formField]="form.fields.limit"
              />
            </app-field>
            <app-field label="Enlace al banco (opcional)">
              <input
                appControl
                type="url"
                inputmode="url"
                autocomplete="off"
                placeholder="https://"
                [formField]="form.fields.paymentUrl"
              />
            </app-field>
            <app-field label="Día de corte (opcional)">
              <input
                appControl
                inputmode="numeric"
                autocomplete="off"
                placeholder="20"
                [formField]="form.fields.closingDay"
              />
            </app-field>
            <app-field label="Día de pago (opcional)">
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
            Corte y pago son los de siempre; puedes ajustarlos mes a mes en el estado de cuenta.
          </p>
        }
        @if (account && openingChanged()) {
          <p class="hint">Cambiarlo cambia el saldo de hoy, porque se cuenta desde ahí.</p>
        }
        <div role="alert">
          @if (twin(); as archived) {
            <div class="notice">
              <p>
                Ya tienes «{{ archived.name }}» de ese tipo y moneda, pero está archivada. Escribe
                otro nombre arriba, o:
              </p>
              <div class="choices">
                @if (!account) {
                  <button type="button" class="btn" (click)="restore(archived)">Reactivarla</button>
                }
                @if (active.isOwner()) {
                  <button type="button" class="btn btn-danger" (click)="purge(archived)">
                    Borrarla para usar su nombre
                  </button>
                }
              </div>
            </div>
          }
        </div>
        <app-error-message [error]="form.error() ?? error()" />
        <div class="actions">
          @if (account) {
            <button type="button" class="btn btn-danger first" (click)="remove()">Eliminar</button>
          }
          <button
            type="button"
            class="btn"
            [attr.aria-disabled]="busy() || null"
            (click)="cancel()"
          >
            Cancelar
          </button>
          <app-submit-button
            [label]="account ? 'Guardar' : 'Crear cuenta'"
            [busy]="busy()"
            [wait]="form.wait()"
          />
        </div>
      </form>
    </app-dialog-frame>
  `,
  styles: `
    .pair {
      display: grid;
      align-items: start;
      gap: var(--space-3);

      @media (width >= 480px) {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }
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
  protected readonly error = signal<DisplayableError | null>(null);

  protected readonly form = apiForm({
    initial: this.initial,
    rules: (path) => {
      required(path.name, { message: 'Escribe el nombre de la cuenta.' });
      maxLength(path.name, 80, { message: 'Usa hasta 80 caracteres.' });
      validate(path.typeName, ({ value, valueOf }) =>
        valueOf(path.type) !== NEW_TYPE
          ? undefined
          : !value().trim()
            ? { kind: 'required', message: 'Escribe el nombre del tipo.' }
            : value().trim().length > 40
              ? { kind: 'maxLength', message: 'Usa hasta 40 caracteres.' }
              : undefined,
      );
      optionalAmount(path.opening, this.initial.opening);
      optionalAmount(path.limit);
      dayOfMonth(path.closingDay);
      dayOfMonth(path.dueDay);
    },
    fieldOfCode: { ACCOUNT_NAME_TAKEN: 'name', ACCOUNT_TYPE_NAME_TAKEN: 'typeName' },
    send: () => this.save(),
  });
  protected readonly busy = computed(() => this.form.busy() || this.working());
  protected readonly isCard = computed(() => this.form.model().type === 'CREDIT_CARD');
  /** Cambiar el nombre, el tipo o la moneda quita el aviso. */
  protected readonly twin = computed(() => {
    const twin = this.archivedTwin();
    return twin && this.looksLike(twin) ? twin : null;
  });
  protected readonly openingChanged = computed(
    () => this.form.model().opening !== this.initial.opening,
  );
  protected readonly openingLabel = computed(() =>
    this.isCard() ? (this.account ? 'Deuda inicial' : 'Deuda actual') : 'Saldo inicial',
  );

  private read(account: Account | undefined) {
    const currency = account?.currency ?? this.active.workspace()?.baseCurrency ?? 'PEN';
    // Una deuda se guarda en negativo, pero se escribe y se lee en positivo
    const opening =
      account?.type === 'CREDIT_CARD' && account.openingBalance !== 0
        ? -account.openingBalance
        : account?.openingBalance;
    return {
      name: account?.name ?? '',
      type: account?.customTypeId ?? account?.type ?? 'CASH',
      typeName: '',
      currency,
      opening: amountText(opening, currency),
      limit: amountText(account?.creditLimit, currency),
      paymentUrl: account?.paymentUrl ?? '',
      closingDay: account?.closingDay?.toString() ?? '',
      dueDay: account?.dueDay?.toString() ?? '',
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

  private body(): AccountInput {
    const value = this.form.model();
    const card = this.isCard();
    const sameKind = this.account && card === (this.account.type === 'CREDIT_CARD');
    const opening = parseAmount(value.opening) ?? 0;
    return {
      name: value.name.trim(),
      ...this.chosenType(),
      currency: value.currency,
      // Sin tocar no se envía: el servidor conserva el suyo
      ...(sameKind && !this.openingChanged()
        ? {}
        : { openingBalance: card && opening !== 0 ? -opening : opening }),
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
    const body = this.body();
    try {
      await firstValueFrom(
        this.account
          ? this.api.invoke(updateAccount, { accountId: this.account.id, body })
          : this.api.invoke(createAccount, { body }),
      );
    } catch (error) {
      const twin =
        error instanceof ApiError && error.code === 'ACCOUNT_NAME_TAKEN'
          ? await this.findArchived()
          : null;
      if (!twin) throw error;
      this.archivedTwin.set(twin);
      return;
    }
    this.toaster.show(this.account ? 'Cambios guardados.' : `«${body.name}» está lista.`);
    this.dialog.close();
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
      this.toaster.show(`«${archived.name}» vuelve a estar activa, con sus movimientos.`);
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
