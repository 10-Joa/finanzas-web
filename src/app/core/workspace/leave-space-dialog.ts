import { DIALOG_DATA, Dialog, DialogRef } from '@angular/cdk/dialog';
import { Component, inject } from '@angular/core';
import { FormField, FormRoot, required } from '@angular/forms/signals';
import { Workspace } from '../../shared/api/models';
import { DialogFrame, FORM_DIALOG } from '../../shared/ui/dialog-frame';
import { ErrorMessage } from '../../shared/ui/error-message';
import { Control, Field } from '../../shared/ui/field';
import { SubmitButton } from '../../shared/ui/submit-button';
import { apiForm } from '../forms/api-form';
import { Workspaces } from './workspaces';
import { Value, texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    leaveSpace: (name: Value) => `Salir de «${name}»`,
    youllStopSeeingItAnd:
      'Dejarás de verlo, y para volver tendrán que invitarte otra vez. Lo que registraste se queda en el espacio.',
    yourPassword: 'Tu contraseña',
    cancel: 'Cancelar',
    leave: 'Salir',
    enterYourPassword: 'Escribe tu contraseña.',
  },
  en: {
    leaveSpace: (name: Value) => `Leave “${name}”`,
    youllStopSeeingItAnd:
      'You’ll lose access, and someone will need to invite you again if you want to come back. Everything you added stays in the space.',
    yourPassword: 'Your password',
    cancel: 'Cancel',
    leave: 'Leave',
    enterYourPassword: 'Enter your password.',
  },
});

export function askToLeave(dialog: Dialog, workspace: Workspace): void {
  dialog.open(LeaveSpaceDialog, { ...FORM_DIALOG, data: workspace });
}

@Component({
  selector: 'app-leave-space-dialog',
  imports: [Control, DialogFrame, ErrorMessage, Field, FormField, FormRoot, SubmitButton],
  template: `
    <app-dialog-frame [heading]="t.leaveSpace(workspace.name)" [busy]="form.busy()">
      <form class="form" [formRoot]="form.fields">
        <p>
          {{ t.youllStopSeeingItAnd }}
        </p>
        <app-field [label]="t.yourPassword">
          <input
            appControl
            type="password"
            autocomplete="current-password"
            [formField]="form.fields.password"
          />
        </app-field>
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
            [label]="t.leave"
            [danger]="true"
            [busy]="form.busy()"
            [wait]="form.wait()"
          />
        </div>
      </form>
    </app-dialog-frame>
  `,
})
export class LeaveSpaceDialog {
  protected readonly t = TEXT;
  private readonly dialog = inject<DialogRef>(DialogRef);
  private readonly workspaces = inject(Workspaces);
  protected readonly workspace = inject<Workspace>(DIALOG_DATA);

  protected readonly form = apiForm({
    initial: { password: '' },
    rules: (path) => {
      required(path.password, { message: TEXT.enterYourPassword });
    },
    fieldOfCode: { CURRENT_PASSWORD_INCORRECT: 'password' },
    send: async ({ password }) => {
      await this.workspaces.leave(this.workspace, password);
      this.dialog.close();
    },
  });

  protected cancel(): void {
    if (!this.form.busy()) {
      this.dialog.close();
    }
  }
}
