import { DialogRef } from '@angular/cdk/dialog';
import { Component, inject } from '@angular/core';
import { FormField, FormRoot, maxLength, validate } from '@angular/forms/signals';
import { Account } from '../../core/auth/account';
import { Session } from '../../core/auth/session';
import { apiForm } from '../../core/forms/api-form';
import { DialogFrame } from '../../shared/ui/dialog-frame';
import { ErrorMessage } from '../../shared/ui/error-message';
import { Control, Field } from '../../shared/ui/field';
import { SubmitButton } from '../../shared/ui/submit-button';
import { Toaster } from '../../shared/ui/toast';
import { texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    changeName: 'Cambiar nombre',
    yourName: 'Tu nombre',
    forExampleAna: 'Ej.: Ana Torres',
    thisIsHowOthersSee:
      'Así te ven los demás y así sales en el historial de cambios, también en lo que hiciste antes.',
    cancel: 'Cancelar',
    save: 'Guardar',
    enterYourName: 'Escribe tu nombre.',
    useUpTo120Characters: 'Usa hasta 120 caracteres.',
    nameChanged: 'Nombre cambiado.',
  },
  en: {
    changeName: 'Change name',
    yourName: 'Your name',
    forExampleAna: 'E.g. Ana Torres',
    thisIsHowOthersSee:
      'This is how others see you and how you appear in the change history, including what you did before.',
    cancel: 'Cancel',
    save: 'Save',
    enterYourName: 'Enter your name.',
    useUpTo120Characters: 'Use up to 120 characters.',
    nameChanged: 'Name changed.',
  },
});

@Component({
  selector: 'app-rename-dialog',
  imports: [Control, DialogFrame, ErrorMessage, Field, FormField, FormRoot, SubmitButton],
  template: `
    <app-dialog-frame [heading]="t.changeName" [busy]="form.busy()">
      <form class="form" [formRoot]="form.fields">
        <app-field [label]="t.yourName">
          <input
            appControl
            autocomplete="name"
            [placeholder]="t.forExampleAna"
            [formField]="form.fields.name"
          />
        </app-field>
        <p class="hint">
          {{ t.thisIsHowOthersSee }}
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
          <app-submit-button [label]="t.save" [busy]="form.busy()" [wait]="form.wait()" />
        </div>
      </form>
    </app-dialog-frame>
  `,
})
export class RenameDialog {
  protected readonly t = TEXT;
  private readonly account = inject(Account);
  private readonly dialog = inject<DialogRef>(DialogRef);
  private readonly toaster = inject(Toaster);

  protected readonly form = apiForm({
    initial: { name: inject(Session).user()?.name ?? '' },
    rules: (path) => {
      validate(path.name, ({ value }) =>
        value().trim() ? undefined : { kind: 'required', message: TEXT.enterYourName },
      );
      maxLength(path.name, 120, { message: TEXT.useUpTo120Characters });
    },
    send: async ({ name }) => {
      await this.account.rename(name.trim());
      this.toaster.show(TEXT.nameChanged);
      this.dialog.close();
    },
  });

  protected cancel(): void {
    if (!this.form.busy()) {
      this.dialog.close();
    }
  }
}
