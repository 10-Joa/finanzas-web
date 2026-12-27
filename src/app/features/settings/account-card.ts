import { Dialog } from '@angular/cdk/dialog';
import { Component, inject, signal } from '@angular/core';
import { Account } from '../../core/auth/account';
import { Session } from '../../core/auth/session';
import { FORM_DIALOG } from '../../shared/ui/dialog-frame';
import { ChangePasswordDialog } from './change-password-dialog';
import { RenameDialog } from './rename-dialog';

@Component({
  selector: 'app-account-card',
  host: { role: 'region', 'aria-labelledby': 'account' },
  template: `
    <h2 id="account">Tu cuenta</h2>
    <p>{{ session.user()?.name }}</p>
    <p class="hint">{{ session.user()?.email }}</p>
    <div class="buttons">
      <button type="button" class="btn" (click)="rename()">Cambiar nombre</button>
      <button type="button" class="btn" (click)="changePassword()">Cambiar contraseña</button>
      <button
        type="button"
        class="btn"
        [attr.aria-disabled]="leaving() || null"
        (click)="signOut()"
      >
        {{ leaving() ? 'Cerrando…' : 'Cerrar sesión' }}
      </button>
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
  private readonly dialog = inject(Dialog);
  private readonly account = inject(Account);
  protected readonly session = inject(Session);
  protected readonly leaving = signal(false);

  protected rename(): void {
    this.dialog.open(RenameDialog, FORM_DIALOG);
  }

  protected changePassword(): void {
    this.dialog.open(ChangePasswordDialog, FORM_DIALOG);
  }

  /** `Shell` lleva a Entrar en cuanto la sesión se cierra. */
  protected signOut(): void {
    if (!this.leaving()) {
      this.leaving.set(true);
      void this.account.signOut();
    }
  }
}
