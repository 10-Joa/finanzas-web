import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, inject } from '@angular/core';
import { FormField, FormRoot } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { positiveAmount } from '../../core/forms/amount-rules';
import { apiForm } from '../../core/forms/api-form';
import { ApiError } from '../../core/http/api-error';
import { Transactions } from '../../core/transactions/transactions';
import { Api } from '../../shared/api/api';
import { markInstallment } from '../../shared/api/functions';
import { Installment, InstallmentPlan } from '../../shared/api/models';
import { amountText, parseAmount } from '../../shared/format/amounts';
import { formatDate } from '../../shared/format/dates';
import { DialogFrame } from '../../shared/ui/dialog-frame';
import { ErrorMessage } from '../../shared/ui/error-message';
import { Control, Field } from '../../shared/ui/field';
import { SubmitButton } from '../../shared/ui/submit-button';
import { Toaster } from '../../shared/ui/toast';
import { Value, texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    itDoesntMoveMoney: 'No mueve dinero.',
    thePaymentIsRecordedOnly: 'El pago se anota una sola vez, al pagar la tarjeta en Cuentas.',
    howMuchTheBankCharged: 'Cuánto cobró el banco (',
    ifItChargedInterestOr:
      'Si cobró interés o desgravamen, escribe el total: lo de más se suma a lo que debes en la tarjeta, en «Intereses y comisiones».',
    cancel: 'Cancelar',
    markAsPaid: 'Marcar como pagada',
    due: (dueDate: Value) => `Vence el ${dueDate}`,
    installmentMarkedAsPaid: 'Cuota marcada como pagada.',
    thatInstallmentWasAlreadyPaid: 'Esa cuota ya estaba pagada.',
    installmentPaid: (number: Value, count: Value) => `Cuota ${number} de ${count} pagada`,
  },
  en: {
    itDoesntMoveMoney: 'It doesn’t move money.',
    thePaymentIsRecordedOnly:
      'The payment is only counted once, when you pay the card in Accounts.',
    howMuchTheBankCharged: 'How much the bank charged (',
    ifItChargedInterestOr:
      'If it included interest or insurance, enter the total. The extra is added to what you owe on the card, under “Interest and fees”.',
    cancel: 'Cancel',
    markAsPaid: 'Mark as paid',
    due: (dueDate: Value) => `Due ${dueDate}`,
    installmentMarkedAsPaid: 'Installment marked as paid.',
    thatInstallmentWasAlreadyPaid: 'That installment was already paid.',
    installmentPaid: (number: Value, count: Value) => `Installment ${number} of ${count} paid`,
  },
});

export interface MarkDialogData {
  plan: InstallmentPlan;
  installment: Installment;
  currency: string;
}

/** Decir que una cuota ya se pagó con la tarjeta. No es un pago: solo cambia su estado. */
@Component({
  selector: 'app-mark-dialog',
  imports: [Control, DialogFrame, ErrorMessage, Field, FormField, FormRoot, SubmitButton],
  template: `
    <app-dialog-frame
      [heading]="t.installmentPaid(installment.number, plan.installmentsCount)"
      [busy]="form.busy()"
    >
      <form class="form" [formRoot]="form.fields">
        <p class="hint">{{ plan.description }} · {{ due }}</p>
        <p class="notice">
          <strong>{{ t.itDoesntMoveMoney }}</strong> {{ t.thePaymentIsRecordedOnly }}
        </p>
        <app-field [label]="t.howMuchTheBankCharged + data.currency + ')'">
          <input
            appControl
            inputmode="decimal"
            autocomplete="off"
            placeholder="0.00"
            [formField]="form.fields.actualAmount"
          />
        </app-field>
        <p class="hint">
          {{ t.ifItChargedInterestOr }}
        </p>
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
          <app-submit-button [label]="t.markAsPaid" [busy]="form.busy()" [wait]="form.wait()" />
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
export class MarkDialog {
  protected readonly t = TEXT;
  private readonly api = inject(Api);
  private readonly toaster = inject(Toaster);
  private readonly transactions = inject(Transactions);
  private readonly dialog = inject<DialogRef>(DialogRef);
  protected readonly data = inject<MarkDialogData>(DIALOG_DATA);
  protected readonly plan = this.data.plan;
  protected readonly installment = this.data.installment;
  protected readonly due = TEXT.due(formatDate(this.installment.dueDate, 'short'));

  protected readonly form = apiForm({
    initial: { actualAmount: amountText(this.installment.estimatedAmount, this.data.currency) },
    rules: (path) => positiveAmount(path.actualAmount, () => this.data.currency),
    fieldOfCode: { AMOUNT_MUST_BE_POSITIVE: 'actualAmount' },
    send: () => this.save(),
  });

  private async save(): Promise<void> {
    try {
      await firstValueFrom(
        this.api.invoke(markInstallment, {
          planId: this.plan.id,
          number: this.installment.number,
          body: {
            paid: true,
            actualAmount: parseAmount(this.form.model().actualAmount) ?? undefined,
          },
        }),
      );
      this.toaster.show(TEXT.installmentMarkedAsPaid);
    } catch (error) {
      // Tras un fallo de red sí había llegado, o se hizo desde otro equipo
      if (!(error instanceof ApiError) || error.code !== 'INSTALLMENT_ALREADY_PAID') {
        throw error;
      }
      this.toaster.show(TEXT.thatInstallmentWasAlreadyPaid);
    }
    this.transactions.notify();
    this.dialog.close();
  }

  protected cancel(): void {
    if (!this.form.busy()) {
      this.dialog.close();
    }
  }
}
