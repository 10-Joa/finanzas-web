import { Dialog } from '@angular/cdk/dialog';
import { Component, inject, signal } from '@angular/core';
import { Account } from '../../core/auth/account';
import { Session } from '../../core/auth/session';
import { FORM_DIALOG } from '../../shared/ui/dialog-frame';
import { EmptyState } from '../../shared/ui/empty-state';
import { PageHeader } from '../../shared/ui/page-header';
import { ChangePasswordDialog } from './change-password-dialog';

/** De momento, solo la cuenta. El espacio y sus miembros se construyen en F2. */
@Component({
  selector: 'app-settings-page',
  imports: [EmptyState, PageHeader],
  template: `
    <app-page-header heading="Ajustes" />
    <section class="card" aria-labelledby="account">
      <h2 id="account">Tu cuenta</h2>
      <p>{{ session.user()?.name }}</p>
      <p class="hint">{{ session.user()?.email }}</p>
      <div class="buttons">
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
    </section>
    <app-empty-state
      heading="Estamos construyendo esta sección"
      description="Aquí podrás configurar tu espacio y sus miembros."
    />
  `,
  styles: `
    section {
      margin-block-end: var(--space-4);
      overflow-wrap: anywhere;
    }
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
export class SettingsPage {
  private readonly dialog = inject(Dialog);
  private readonly account = inject(Account);
  protected readonly session = inject(Session);
  protected readonly leaving = signal(false);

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
