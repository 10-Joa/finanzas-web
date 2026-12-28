import { Dialog } from '@angular/cdk/dialog';
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Session } from '../../core/auth/session';
import { FORM_DIALOG } from '../../shared/ui/dialog-frame';
import { ChangePasswordDialog } from './change-password-dialog';
import { RenameDialog } from './rename-dialog';
import { texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    yourAccount: 'Tu cuenta',
    changeName: 'Cambiar nombre',
    changePassword: 'Cambiar contraseña',
    deleteMyAccount: 'Eliminar mi cuenta',
  },
  en: {
    yourAccount: 'Your account',
    changeName: 'Change name',
    changePassword: 'Change password',
    deleteMyAccount: 'Delete my account',
  },
});

@Component({
  selector: 'app-account-card',
  imports: [RouterLink],
  host: { role: 'region', 'aria-labelledby': 'account' },
  template: `
    <h2 id="account">{{ t.yourAccount }}</h2>
    <p>{{ session.user()?.name }}</p>
    <p class="hint">{{ session.user()?.email }}</p>
    <div class="buttons">
      <button type="button" class="btn" (click)="rename()">{{ t.changeName }}</button>
      <button type="button" class="btn" (click)="changePassword()">{{ t.changePassword }}</button>
      <a class="btn btn-danger" routerLink="/settings/delete-account">{{ t.deleteMyAccount }}</a>
    </div>
  `,
  styles: `
    h2 {
      margin-block-end: var(--space-2);
    }
    .buttons {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
      margin-block-start: var(--space-3);
    }
  `,
})
export class AccountCard {
  protected readonly t = TEXT;
  private readonly dialog = inject(Dialog);
  protected readonly session = inject(Session);

  protected rename(): void {
    this.dialog.open(RenameDialog, FORM_DIALOG);
  }

  protected changePassword(): void {
    this.dialog.open(ChangePasswordDialog, FORM_DIALOG);
  }
}
