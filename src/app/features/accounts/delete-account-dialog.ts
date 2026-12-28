import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, computed, inject, resource, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiError } from '../../core/http/api-error';
import { ActiveWorkspace } from '../../core/workspace/active-workspace';
import { Api } from '../../shared/api/api';
import { deleteAccount, listAccounts, previewAccountDeletion } from '../../shared/api/functions';
import { Account, AccountDeletionPreview } from '../../shared/api/models';
import { MoneyPipe } from '../../shared/format/money';
import { DialogFrame } from '../../shared/ui/dialog-frame';
import { DisplayableError, ErrorMessage } from '../../shared/ui/error-message';
import { LoadState } from '../../shared/ui/load-state';
import { Toaster } from '../../shared/ui/toast';
import { counted, texts, Value } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    deleteArchived: (name: Value) => `Borrar «${name}»`,
    deleteAccount: (name: Value) => `Eliminar «${name}»`,
    itHasWhatDoYou: (movements: Value) => `Tiene ${movements}. ¿Qué quieres hacer?`,
    archiveIt: 'Archivarla',
    itsHiddenAndNoLonger:
      'Deja de verse y de sumar en el total. Conserva sus movimientos y puedes reactivarla cuando quieras.',
    deleteItWithItsTransactions: 'Borrarla con sus movimientos',
    asIfItHadNever: 'Como si nunca hubiera existido. Podrás crear otra con el mismo nombre.',
    itHasNoTransactions: 'No tiene movimientos.',
    thisCantBeUndone: 'No se puede deshacer.',
    willBeDeleted: (movements: Value) => `Se borrarán ${movements}.`,
    ifYouPaidAnInstallment:
      'Si con alguno pagaste una cuota, volverá a estar pendiente. Si era el aporte a una meta, se quitará de ella.',
    theBalanceOfTheseAlso: 'También cambia el saldo de:',
    cancel: 'Cancelar',
    oneMoment: 'Un momento…',
    archive: 'Archivar',
    delete: 'Borrar',
    deleteTheAccountAnd: (movements: Value) => `Borrar la cuenta y ${movements}`,
    quoted: (label: Value) => `«${label}»`,
    youDeleted: (name: Value) => `Borraste ${name}.`,
    isArchived: (name: Value) => `${name} está archivada.`,
    itsTransactionsChangedNowThere: (count: Value) =>
      `Sus movimientos cambiaron: ahora son ${count}. Revísalo.`,
    transactions: ['movimiento', 'movimientos'],
  },
  en: {
    deleteArchived: (name: Value) => `Delete “${name}”`,
    deleteAccount: (name: Value) => `Delete “${name}”`,
    itHasWhatDoYou: (movements: Value) => `It has ${movements}. What would you like to do?`,
    archiveIt: 'Archive it',
    itsHiddenAndNoLonger:
      'It’s hidden and no longer counts toward the total. Its transactions are kept, and you can unarchive it anytime.',
    deleteItWithItsTransactions: 'Delete it with its transactions',
    asIfItHadNever: 'As if it never existed. You can create another one with the same name.',
    itHasNoTransactions: 'It has no transactions.',
    thisCantBeUndone: 'This can’t be undone.',
    willBeDeleted: (movements: Value) => `${movements} will be deleted.`,
    ifYouPaidAnInstallment:
      'Any installments you paid with them will go back to pending, and any goal contributions will be removed.',
    theBalanceOfTheseAlso: 'These balances will change too:',
    cancel: 'Cancel',
    oneMoment: 'One moment…',
    archive: 'Archive',
    delete: 'Delete',
    deleteTheAccountAnd: (movements: Value) => `Delete the account and ${movements}`,
    quoted: (label: Value) => `“${label}”`,
    youDeleted: (name: Value) => `You deleted ${name}.`,
    isArchived: (name: Value) => `${name} is archived.`,
    itsTransactionsChangedNowThere: (count: Value) =>
      `Its transactions have changed. It now has ${count}. Please check.`,
    transactions: ['transaction', 'transactions'],
  },
});

export interface DeleteAccountData {
  account: Account;
  /** Cómo nombrar cada cuenta: con su tipo y moneda si otra se llama igual. */
  labels: ReadonlyMap<string, string>;
}

/**
 * Archivar una cuenta o borrarla con todos sus movimientos. Lo segundo no se deshace y es solo del dueño, así que antes se
 * ve qué cambia. Se cierra con `'purged'` si su nombre quedó libre.
 */
@Component({
  selector: 'app-delete-account-dialog',
  imports: [DialogFrame, ErrorMessage, LoadState, MoneyPipe],
  template: `
    <app-dialog-frame
      [heading]="account.archived ? t.deleteArchived(label) : t.deleteAccount(label)"
      [busy]="busy()"
    >
      <div class="form">
        <app-load-state [of]="preview" />
        @if (preview.hasValue()) {
          @let count = preview.value().transactions;
          @if (count > 0 && !account.archived) {
            <fieldset [disabled]="busy()">
              <legend class="hint">{{ t.itHasWhatDoYou(movements()) }}</legend>
              <label class="choice">
                <input
                  type="radio"
                  name="how"
                  [checked]="!everything()"
                  (change)="everything.set(false)"
                />
                <span>
                  <strong>{{ t.archiveIt }}</strong>
                  <span class="hint">
                    {{ t.itsHiddenAndNoLonger }}
                  </span>
                </span>
              </label>
              @if (active.isOwner()) {
                <label class="choice">
                  <input
                    type="radio"
                    name="how"
                    [checked]="everything()"
                    (change)="everything.set(true)"
                  />
                  <span>
                    <strong>{{ t.deleteItWithItsTransactions }}</strong>
                    <span class="hint">
                      {{ t.asIfItHadNever }}
                    </span>
                  </span>
                </label>
              }
            </fieldset>
          } @else if (count === 0) {
            <p>{{ t.itHasNoTransactions }}</p>
          }
          @if (purging() && count > 0) {
            <div class="warning">
              <p>
                <strong>{{ t.thisCantBeUndone }}</strong> {{ t.willBeDeleted(movements()) }}
              </p>
              <p>
                {{ t.ifYouPaidAnInstallment }}
              </p>
              @if (preview.value().affectedAccounts.length > 0) {
                <p>{{ t.theBalanceOfTheseAlso }}</p>
                <ul>
                  @for (other of preview.value().affectedAccounts; track other.accountId) {
                    <li>
                      {{ labels.get(other.accountId) ?? other.name }}:
                      <strong>{{ other.change | money: other.currency : { signed: true } }}</strong>
                    </li>
                  }
                </ul>
              }
            </div>
          }
        }
        <app-error-message [error]="error()" />
        <div class="actions">
          <button
            type="button"
            class="btn"
            [attr.aria-disabled]="busy() || null"
            (click)="cancel()"
          >
            {{ t.cancel }}
          </button>
          @if (preview.hasValue()) {
            <button
              type="button"
              class="btn"
              [class.btn-danger]="purging()"
              [attr.aria-disabled]="busy() || null"
              (click)="confirm()"
            >
              {{ action() }}
            </button>
          }
        </div>
      </div>
    </app-dialog-frame>
  `,
  styles: `
    fieldset {
      display: grid;
      gap: var(--space-2);
      min-inline-size: 0;
      margin: 0;
      padding: 0;
      border: 0;
    }
    legend {
      margin-block-end: var(--space-2);
      padding: 0;
    }
    .choice {
      display: flex;
      gap: var(--space-3);
      min-block-size: var(--touch);
      padding: var(--space-3);
      border: 1px solid var(--color-field-border);
      border-radius: var(--radius-control);
      cursor: pointer;

      &:has(:checked) {
        border-color: var(--color-primary);
        box-shadow: inset 0 0 0 1px var(--color-primary);
      }
    }
    .choice > span {
      display: grid;
    }
    input {
      flex: none;
      inline-size: 1.25rem;
      block-size: 1.25rem;
      margin: 0;
      accent-color: var(--color-primary);
    }
    .warning {
      display: grid;
      gap: var(--space-2);
      padding: var(--space-3);
      border: 1px solid var(--color-danger);
      border-radius: var(--radius-control);
      overflow-wrap: anywhere;
    }
    .warning ul {
      padding-inline-start: var(--space-4);
    }
  `,
})
export class DeleteAccountDialog {
  protected readonly t = TEXT;
  private readonly api = inject(Api);
  private readonly dialog = inject<DialogRef<'purged' | 'archived'>>(DialogRef);
  private readonly toaster = inject(Toaster);
  protected readonly active = inject(ActiveWorkspace);
  private readonly data = inject<DeleteAccountData>(DIALOG_DATA);
  protected readonly account = this.data.account;
  protected readonly labels = this.data.labels;
  protected readonly label = this.labels.get(this.account.id) ?? this.account.name;
  protected readonly everything = signal(this.account.archived);
  protected readonly busy = signal(false);
  protected readonly error = signal<DisplayableError | null>(null);

  protected readonly preview = resource({ loader: () => this.load() });
  private readonly count = computed(() =>
    this.preview.hasValue() ? this.preview.value().transactions : 0,
  );
  protected readonly movements = computed(() => counted(this.count(), TEXT.transactions));
  protected readonly purging = computed(() => this.everything() || this.count() === 0);
  protected readonly action = computed(() => {
    if (this.busy()) {
      return TEXT.oneMoment;
    }
    if (!this.purging()) {
      return TEXT.archive;
    }
    return this.count() === 0 ? TEXT.delete : TEXT.deleteTheAccountAnd(this.movements());
  });

  protected cancel(): void {
    if (!this.busy()) {
      this.dialog.close();
    }
  }

  protected async confirm(): Promise<void> {
    if (this.busy()) {
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    try {
      if (this.purging() && (await this.changedMeanwhile())) {
        return;
      }
      const purged = await this.send();
      const name = TEXT.quoted(this.label);
      this.toaster.show(purged ? TEXT.youDeleted(name) : TEXT.isArchived(name));
      this.dialog.close(purged ? 'purged' : 'archived');
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      this.error.set(error);
    } finally {
      this.busy.set(false);
    }
  }

  /** Otra persona pudo registrar algo desde que se abrió el aviso: no se borra lo que no se avisó. */
  private async changedMeanwhile(): Promise<boolean> {
    const latest = await this.load();
    const changed = latest.transactions !== this.count();
    if (changed) {
      this.preview.set(latest);
      this.error.set({
        message: TEXT.itsTransactionsChangedNowThere(this.count()),
      });
    }
    return changed;
  }

  /** `true` si se borró, `false` si quedó archivada. */
  private async send(): Promise<boolean> {
    const accountId = this.account.id;
    const withTransactions = this.purging() && this.active.isOwner();
    await firstValueFrom(this.api.invoke(deleteAccount, { accountId, withTransactions }));
    if (withTransactions || !this.purging()) {
      return withTransactions;
    }
    // Sin movimientos y sin ser dueño, decide el servidor: si alguna vez tuvo alguno, la archiva
    const all = await firstValueFrom(this.api.invoke(listAccounts, { includeArchived: true }));
    return !all.some(({ id }) => id === accountId);
  }

  private load(): Promise<AccountDeletionPreview> {
    return firstValueFrom(this.api.invoke(previewAccountDeletion, { accountId: this.account.id }));
  }
}
